"""Opt-in expressive speech with audio-derived, transcript-checked captions.

Gemini has a free tier, not an unlimited-free guarantee. Keep account billing
unchanged and fall back at the whole-video boundary on quota/alignment failures.
"""
import base64
from functools import lru_cache
import json
import math
import os
import re
import time
from urllib.error import HTTPError, URLError
from http.client import IncompleteRead, RemoteDisconnected
import urllib.request
import wave


class SpeechPerformanceError(ValueError):
    """A complete retake may fix delivery; quotas/configuration may not."""


_ONES = {word: n for n, word in enumerate(
    'zero one two three four five six seven eight nine ten eleven twelve thirteen '
    'fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
_TENS = {word: n * 10 for n, word in enumerate(
    'twenty thirty forty fifty sixty seventy eighty ninety'.split(), 2)}
_ORDINALS = {word + 'th': n for word, n in _ONES.items()} | {word[:-1] + 'ieth': n for word, n in _TENS.items()} | {
    'first': 1, 'third': 3, 'fifth': 5, 'eighth': 8, 'ninth': 9, 'twelfth': 12}  # "second" is also a unit of time
_ATOM = re.compile(r'(?P<point>(?<=\d)\s*\.(?=\d))|(?P<minus>(?<!\w)[-−](?=\d))|(?P<number>\d{1,3}(?:,\d{3})+(?!\d)|\d+)'
                   r'|(?P<th>(?<=\d)(?:st|nd|rd|th)(?![^\W\d_]))|(?P<word>[^\W\d_]+?(?:(?<=[a-z])(?=[A-Z])|(?![^\W\d_])))'
                   r'|(?P<symbol>[^\s,.:;!?()\[\]{}"“”–—…-])')
_JOINED, _SPACE, _BREAK = 0, 1, 2  # what separates a piece from the one before it


def _spoken_number(pieces, i):
    """(value, next index) of the number spoken from piece i: 7, 45, 650, 40,000."""
    near = lambda k: k < len(pieces) and pieces[k][3] != _BREAK
    is_number = lambda k: near(k) and re.fullmatch(r'0|[1-9]\d*', pieces[k][0])

    def part(k):
        value = int(pieces[k][0])
        if value in _TENS.values() and is_number(k + 1) and 0 < int(pieces[k + 1][0]) < 10:
            return value + int(pieces[k + 1][0]), k + 2
        return value, k + 1

    def add(value, k, unit):
        """'... hundred [and] forty-five', unless that starts a number of its own."""
        n = k + 1 if near(k) and pieces[k][0] == 'and' else k
        if is_number(n):
            more, end = part(n)
            if more < unit and not (near(end) and pieces[end][0] == ('hundred' if unit == 100 else 'thousand')):
                return value + more, end, more
        return value, k, 0

    if pieces[i][0] == 'a' and near(i + 1) and pieces[i + 1][0] in ('hundred', 'thousand'):
        value, k = 1, i + 1
    elif re.fullmatch(r'0|[1-9]\d*', pieces[i][0]):
        value, k = part(i)
    else:
        return None, i
    thousands = 0
    while near(k) and pieces[k][0] in ('hundred', 'thousand'):
        if pieces[k][0] == 'hundred' and value < 100:
            value, k, _ = add(value * 100, k + 1, 100)
        elif pieces[k][0] == 'thousand' and value < 1000 and not thousands:
            thousands = value * 1000
            total, k, value = add(thousands, k + 1, 1000)
            if not value:
                break
        else:
            break
    return thousands + value, k


def _pieces(words):
    """Speech as [text, first word, last word, separation], one spelling per sound.

    The recognizer writes "650", "SHA-256" and "vision language" where a script
    says "six hundred fifty", "SHA 256" and "vision-language". Numbers become
    digits, whatever they are read as; every other word stays exact.
    """
    raw, owner = '', []
    for i, word in enumerate(words):
        text = ('' if word.get('glued') else ' ') + re.sub("['’‘]", '', word['text'])
        raw += text
        owner += [i] * len(text)
    atoms, end = [], 0
    for match in _ATOM.finditer(raw):
        between, kind, text = raw[end:match.start()], match.lastgroup, match[0].lower()
        gap = _JOINED if between in ('', '.') or between.strip() == '-' else _BREAK if between.strip() else _SPACE
        at, end = owner[match.start()], match.end()
        after_tens = atoms and gap != _BREAK and atoms[-1][0] in map(str, _TENS.values())
        ordinal = 2 if text == 'second' and after_tens else _ORDINALS.get(text)
        if kind == 'number':
            text = text.replace(',', '')
        elif kind == 'word' and ordinal:
            atoms.append([str(ordinal), at, at, gap])
            text, gap = 'th', _JOINED
        elif kind == 'word':
            text = str({**_ONES, **_TENS}.get(text, 'dollar' if text == 'dollars' else text))
        elif kind != 'symbol':
            text = kind
        atoms.append([{'%': 'percent', '+': 'plus'}.get(text, text), at, at, gap])

    pieces, i = [], 0
    while i < len(atoms):
        text, first, last, gap = atoms[i]
        value, end = _spoken_number(atoms, i)
        scale = None
        if value is not None:
            last = atoms[end - 1][2]
            scale = next((s for s in (12, 9, 6) if value and value % 10 ** s == 0), None)  # 9,000,000
            text = str(value // 10 ** scale if scale else value)
        before = pieces[-1] if pieces else None
        if before and gap != _BREAK and text.isdecimal() and before[0].isdecimal() and (
                pieces[-2:-1] and pieces[-2][0] == 'point'  # "point two five" is .25
                or len(text) == len(before[0]) == 2 and before[0] >= '10' <= text):  # "twenty twenty-six" is 2026
            before[0] += text
            before[2] = last
        else:
            pieces.append([text, first, last, gap])
        if scale:
            pieces.append([{12: 'trillion', 9: 'billion', 6: 'million'}[scale], last, last, _SPACE])
        i = max(end, i + 1)

    for i, piece in enumerate(pieces):  # "$1.2 million" is said "1.2 million dollars"
        if piece[0] == '$' and i + 1 < len(pieces) and pieces[i + 1][0].isdecimal():
            k = i + 4 if [p[0] for p in pieces[i + 2:i + 3]] == ['point'] else i + 2
            k += [p[0] for p in pieces[k:k + 1]] in (['million'], ['billion'], ['trillion'])
            last = pieces[k - 1][2]
            pieces[i:k] = pieces[i + 1:k] + [['dollar', last, last, _SPACE]]
    return pieces


def _canonical(text):
    return ' '.join(piece[0] for piece in _pieces([dict(text=token) for token in text.split()]))


def _joined(pieces):
    """(all letters and digits, {offset of each piece: its separation})"""
    text, starts = '', {}
    for piece in pieces:
        starts[len(text)] = piece[3]
        text += piece[0]
    return text, starts


def _difference(script, heard):
    """Offset of the first real difference, or None when the speech matches."""
    (a, a_starts), (b, b_starts) = _joined(script), _joined(heard)
    same = len(os.path.commonprefix([a, b]))
    for at in range(1, same):
        # "vision-language" may be heard as one word or two, but "now here"
        # must not match "nowhere", nor "3:30" match "330".
        if a[at - 1].isdigit() == a[at].isdigit() and {a_starts.get(at), b_starts.get(at)} in ({None, _SPACE}, {None, _BREAK}):
            return at
    return None if a == b else same


def align_script(text, words, seconds):
    """Use measured word intervals; reject changed/missing speech.

    ASR sometimes splits hyphenated words or joins a written number. Keep the
    source spelling, grouping words that share an acoustic interval instead of
    manufacturing sub-word timing from character counts.
    """
    previous = 0.0
    for word in words:
        start, end = float(word['start']), float(word['end'])
        if not all(math.isfinite(v) for v in (start, end)) or not 0 <= previous <= start <= end <= seconds + .05:
            raise ValueError('Invalid expressive speech alignment')
        previous = end
    tokens = text.split()
    script, heard = _pieces([dict(text=token) for token in tokens]), _pieces(words)
    at = _difference(script, heard)
    if at is not None or not heard:
        # Short diagnostics make production fallback actionable. The acceptance
        # comparison stays exact, including numbers, signs and negations.
        def around(pieces):
            starts = list(_joined(pieces)[1])
            i = max((n for n, start in enumerate(starts) if start <= (at or 0)), default=0)
            i += bool(pieces) and (at or 0) >= len(_joined(pieces)[0])
            return i, ' '.join(piece[0] for piece in pieces[i:i + 5])
        (n, expected), (_, actual) = around(script), around(heard)
        raise SpeechPerformanceError('Expressive speech transcript differs from the script '
            f'at word {n + 1}: expected {expected!r}, heard {actual!r}')
    spans, heard_at, offset = [], {}, 0
    for piece, first, last, _ in heard:
        heard_at[offset] = words[first:last + 1]
        spans.append((offset, offset + len(piece), float(words[first]['start']), float(words[last]['end'])))
        offset += len(piece)
    ranges, exact, offset = {}, {}, 0
    for piece, first, last, _ in script:
        said = heard_at.get(offset, [])
        if first < last and [_canonical(w['text']) for w in said] == [_canonical(token) for token in tokens[first:last + 1]]:
            exact.update(zip(range(first, last + 1), said))  # "one hundred" heard as two words has two timings
        for i in range(first, last + 1):
            ranges[i] = (ranges.get(i, (offset,))[0], offset + len(piece))
        offset += len(piece)
    result = []
    for i, token in enumerate(tokens):
        if i not in ranges:
            continue
        matches = [s for s in spans if s[0] < ranges[i][1] and s[1] > ranges[i][0]]
        start, end = matches[0][2], matches[-1][3]
        if i in exact:
            start, end = float(exact[i]['start']), float(exact[i]['end'])
        if result and (start < result[-1]['end'] or result[-1]['start'] == result[-1]['end']):
            result[-1]['text'] += ' ' + token
            result[-1]['end'] = max(result[-1]['end'], end)
        else:
            result.append(dict(text=token, start=start, end=end))
    if result[-1]['start'] == result[-1]['end']:
        raise ValueError('Final spoken word has no usable acoustic interval')
    return result


@lru_cache(maxsize=1)
def _alignment_model():
    from faster_whisper import WhisperModel
    # base.en hallucinated an extra "Nice" on the CUDA audition's quiet tail;
    # small recovered the exact line without weakening the transcript guard.
    return WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=2)


def build_speech_prompt(text, rate='+12%'):
    from tts_providers import edge_rate_to_speed
    target_wpm = round(185 * edge_rate_to_speed(rate) / 1.12)
    return (
        'AUDIO PROFILE: Lively, warm tech-and-science creator telling one friend '
        'something surprising. A close, clear conversational voice.\n'
        'SCENE: One connected short story for a phone viewer.\n'
        "DIRECTOR'S NOTES: Make the opening sentence immediate: land its first "
        'three words with conviction, with no introductory breath or long pause. '
        'Settle into a clear explanation, then brighten and lean in at the most '
        'surprising fact. Give the written reaction audible surprise and questions '
        'a curious upward inflection. Finish with a confident, useful payoff. '
        'Use connected phrasing, varied stress and natural pitch; avoid a repeated '
        'sentence-ending drop, news-anchor cadence, singsong delivery or shouting. '
        f'Brisk pace, about {target_wpm} words per minute; brief punctuation pauses. '
        'Speak ONLY the exact transcript below. Do not add reactions, filler, '
        'stage directions or a sign-off.\nTRANSCRIPT:\n' + text
    )


def synthesize(text, output, voice='Leda', rate='+12%'):
    key = os.environ.get('GEMINI_API_KEY', '').strip()
    if not key:
        raise ValueError('GEMINI_API_KEY is required for expressive speech')
    prompt = build_speech_prompt(text, rate)
    payload = {'contents': [{'parts': [{'text': prompt}]}], 'generationConfig': {
        'responseModalities': ['AUDIO'], 'speechConfig': {'voiceConfig': {
            'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    request = urllib.request.Request(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
        data=json.dumps(payload).encode(),
        headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    with urllib.request.urlopen(request, timeout=120) as response:
        data = json.load(response)
    candidate = (data.get('candidates') or [{}])[0]
    if candidate.get('finishReason') != 'STOP':
        reason = candidate.get('finishReason', 'no candidate')
        error = SpeechPerformanceError if reason in ('OTHER', 'MAX_TOKENS') else ValueError
        raise error(f'Expressive speech did not complete ({reason})')
    audio = [p['inlineData'] for p in candidate.get('content', {}).get('parts', []) if 'inlineData' in p]
    if len(audio) != 1 or not audio[0].get('mimeType', '').startswith('audio/L16') or 'rate=24000' not in audio[0]['mimeType']:
        raise ValueError('Unexpected expressive speech audio format')
    pcm = base64.b64decode(audio[0]['data'], validate=True)
    if len(pcm) < 1024 or len(pcm) % 2:
        raise ValueError('Empty or invalid expressive speech audio')
    seconds = len(pcm) / 48000
    with wave.open(output, 'wb') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(24000)
        wav.writeframes(pcm)
    for attempt in range(2):
        # Re-decode the same audio once without transcript priming. This can
        # resolve an ASR error without spending another API request, but neither
        # pass may discard mismatched words or manufacture word timestamps.
        segments, _ = _alignment_model().transcribe(output, language='en', word_timestamps=True,
            beam_size=5 if attempt == 0 else 8, condition_on_previous_text=False,
            initial_prompt=text if attempt == 0 else None)
        # A piece without a leading space ("-256", ",000") continues the word before it.
        words = [dict(text=w.word.strip(), start=w.start, end=w.end, glued=not w.word.startswith(' '))
                 for segment in segments for w in segment.words]
        try:
            return align_script(text, words, seconds)
        except SpeechPerformanceError as error:
            if attempt:
                raise
            print(f'[TTS] Gemini alignment recheck on the same audio: {error}')


def synthesize_scenes(batch, voice='Leda', rate='+12%'):
    """One coherent performance; split only between measured scene words.

    Short isolated prompts can elicit unwanted continuations. Whole narration
    gives the performer context and uses one API request per video.
    """
    if not batch:
        return {}
    full_path = batch[0]['out_path'] + '.full.wav'
    try:
        for attempt in range(2):
            try:
                words = synthesize(' '.join(s['text'] for s in batch), full_path, voice=voice, rate=rate)
                break
            except (SpeechPerformanceError, URLError, TimeoutError, ConnectionError, IncompleteRead, RemoteDisconnected) as error:
                transient = (isinstance(error, (URLError, TimeoutError, ConnectionError, IncompleteRead, RemoteDisconnected))
                    and (not isinstance(error, HTTPError) or error.code in (408, 500, 502, 503, 504)))
                if attempt or not (transient or isinstance(error, SpeechPerformanceError)):
                    raise  # Quota/auth/config failures make no further requests.
                if os.path.exists(full_path):
                    os.remove(full_path)
                print(f'[TTS] Gemini complete retake 1/1 ({voice}): {error}')
                if transient:
                    time.sleep(1)
        groups, cursor = [], 0
        for scene in batch:
            target = sum(bool(_canonical(token)) for token in scene['text'].split())
            group, count = [], 0
            while count < target and cursor < len(words):
                word = words[cursor]
                group.append(word)
                count += len(word['text'].split())
                cursor += 1
            if not group or count != target:
                raise ValueError('Expressive alignment crosses a scene boundary')
            groups.append(group)
        if cursor != len(words):
            raise ValueError('Expressive alignment has unassigned words')
        with wave.open(full_path, 'rb') as wav:
            params = wav.getparams()
            pcm = wav.readframes(wav.getnframes())
        rate_hz = params.framerate
        cuts = [0] + [round((a[-1]['end'] + b[0]['start']) * rate_hz / 2)
                      for a, b in zip(groups, groups[1:])] + [params.nframes]
        result = {}
        for scene, group, start, end in zip(batch, groups, cuts, cuts[1:]):
            with wave.open(scene['out_path'], 'wb') as wav:
                wav.setparams(params)
                wav.writeframes(pcm[start * 2:end * 2])
            result[scene['idx']] = {'words': [dict(w, start=max(0., w['start'] - start/rate_hz),
                                                  end=w['end'] - start/rate_hz) for w in group]}
        return result
    except Exception:
        for scene in batch:
            if os.path.exists(scene['out_path']):
                os.remove(scene['out_path'])
        raise
    finally:
        if os.path.exists(full_path):
            os.remove(full_path)
