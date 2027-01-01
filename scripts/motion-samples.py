"""Build one narrated sample video per motion style, for review. Local only:
this never calls a publishing function.

    python3 scripts/motion-samples.py                 # narrate + write props for all six
    python3 scripts/motion-samples.py paper glass     # only these styles
    python3 scripts/motion-samples.py --render        # also render out/motion-styles/<id>.mp4
    python3 scripts/motion-samples.py --render --seed paper=2024

Each style gets the fixture that suits it (so all four packs are shown), a
hand-written narration that says what is on screen, the pipeline's own
voiceover function (edge-tts, the production narrator) for audio and word
timings, and theme.motionStyle set. The scripts are TEST COPY from
tests/fixtures/, not news: do not post these files.

Narration is cached: a style whose props already exist is not re-synthesized
unless --force is given, so re-rendering after a visual change is cheap.
"""
import argparse
import asyncio
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

OUT = ROOT / "out" / "motion-styles"
VOICE = "en-US-AvaNeural"
RATE = "+5%"

# style -> (fixture, music track, default seed, narration per scene)
SAMPLES = {
    "instrument": ("motion-allbeats", "ambient-tech", 11, [
        "A new chip just reset the charts.",
        "It is forty percent faster, measured on the same workload.",
        "And the launch window is close.",
        "On the benchmark, the best of the rest scores eighty-one. The new chip scores one hundred eighteen.",
        "Last year, the fans ran at full blast. This year, it stays silent under load.",
        "So what changed? Smaller transistors, more memory lanes, a cooler idle state, and a faster wake time.",
        "Early reviews are in, at eight point six out of ten.",
        "Want the full test? Follow for the breakdown.",
        "",
    ]),
    "terminal": ("motion-explainer", "cosmic-synth", 11, [
        "Nine million home routers are exposed right now.",
        "A single scan found nine million of them online.",
        "The flaw is simple. Every unit ships with one shared admin password, hardcoded in the firmware.",
        "On the old firmware, anyone can log in. The patch gives every device its own key.",
        "So check yours. Open the router app, install firmware two point four, and change the admin login.",
        "It matters because botnets recruit routers first. They run all day and rarely update.",
        "Your router is a computer too. Treat it like one.",
    ]),
    "blueprint": ("motion-legacy-outro", "ambient-tech", 11, [
        "A battery that charges in nine minutes.",
        "Nine minutes to eighty percent, tested on a full-size cell.",
        "The trick is a ceramic layer that replaces the liquid. No liquid means nothing to catch fire.",
        "Lithium-ion takes forty minutes on a fast charger. Solid-state takes nine, on the same charger.",
        "Here is what it needs. A dry-room factory, lithium metal foil, high stack pressure, and cheaper ceramics.",
        "The catch? It only works under pressure, so the pack needs a heavy steel frame.",
        "Energy per kilogram tells the story. Lead-acid stores forty watt-hours. Lithium-ion, two hundred seventy. Solid-state, four hundred twenty.",
        "Pilot lines start in twenty twenty-seven.",
        "",
    ]),
    "paper": ("motion-people", "lofi-chill", 11, [
        "Meet the late planner. Wildly organized, and also always late.",
        "Their calendar is color-coded, months ahead.",
        "They still arrive late, with coffee.",
        "Somehow, both. At once.",
        "Know one? They need to see this.",
    ]),
    "poster": ("motion-rankings", "cosmic-synth", 11, [
        "We ranked phone battery life.",
        "The test was hours of video playback, at the same brightness, with the same file.",
        "Phone D lasts fourteen hours. Phone C, seventeen. Phone B, twenty-one. And number one?",
        "Phone A, at twenty-six hours.",
    ]),
    "glass": ("motion-quiz", "lofi-chill", 11, [
        "Which planet has the most known moons?",
        "Is it Jupiter, Saturn, Uranus, or Neptune? Pick one.",
        "",
        "Saturn, with one hundred forty-six confirmed moons. More than any other planet.",
    ]),
}
# Round two: styles that share a fixture reuse its narration.
SAMPLES["neon"] = ("motion-allbeats", "cosmic-synth", 11, SAMPLES["instrument"][3])
SAMPLES["sketch"] = ("motion-explainer", "lofi-chill", 11, SAMPLES["terminal"][3])
SAMPLES["transit"] = ("motion-legacy-outro", "ambient-tech", 11, SAMPLES["blueprint"][3])
SAMPLES["isometric"] = ("motion-rankings", "lofi-chill", 11, SAMPLES["poster"][3])
SAMPLES["dither"] = ("motion-quiz", "cosmic-synth", 11, SAMPLES["glass"][3])
SAMPLES["brutal"] = ("motion-people", "cosmic-synth", 11, SAMPLES["paper"][3])
SAMPLES["comic"] = ("motion-allbeats", "lofi-chill", 11, SAMPLES["instrument"][3])
SAMPLES["riso"] = ("motion-explainer", "ambient-tech", 11, SAMPLES["terminal"][3])
SAMPLES["chrome"] = ("motion-legacy-outro", "cosmic-synth", 11, SAMPLES["blueprint"][3])
SAMPLES["studio"] = ("motion-rankings", "ambient-tech", 11, SAMPLES["poster"][3])
SAMPLES["tiles"] = ("motion-allbeats", "lofi-chill", 11, SAMPLES["instrument"][3])
SAMPLES["liquid"] = ("motion-rankings", "lofi-chill", 11, SAMPLES["poster"][3])
SAMPLES["papercut"] = ("motion-explainer", "lofi-chill", 11, SAMPLES["terminal"][3])
SAMPLES["deco"] = ("motion-rankings", "lofi-chill", 11, SAMPLES["poster"][3])
SAMPLES["desktop"] = ("motion-explainer", "lofi-chill", 11, SAMPLES["terminal"][3])

# Styles that draw with WebGL (three.js) render with --gl=swangle, as in
# production (main.py WEBGL_MOTION_STYLES).
WEBGL_STYLES = {"studio"}


def build_props(style: str, seed: int, force: bool) -> Path:
    fixture, track, _default_seed, lines = SAMPLES[style]
    props_path = OUT / f"props-{style}.json"
    if props_path.exists() and not force:
        props = json.loads(props_path.read_text())
        if props["theme"].get("seed") != seed:
            props["theme"]["seed"] = seed
            props_path.write_text(json.dumps(props, indent=1, ensure_ascii=False) + "\n")
        print(f"[{style}] props cached: {props_path.relative_to(ROOT)} (seed {seed})")
        return props_path

    import main  # heavy import; only when narration is actually needed

    props = json.loads((ROOT / "tests" / "fixtures" / f"{fixture}.json").read_text())
    scenes = props["scenes"]
    if len(lines) != len(scenes):
        raise SystemExit(f"{style}: {len(lines)} narration lines for {len(scenes)} scenes")
    for scene, line in zip(scenes, lines):
        scene["voiceover"] = line
    # As in production, the outro card is not narrated: it is appended after
    # the voiceover pass and plays under the sting.
    spoken = [sc for sc in scenes if sc.get("type") != "outro"]
    label = f"motion-sample-{style}"
    main.render_status_store.setdefault(label, {})
    name, words = asyncio.run(main.generate_voiceover_and_alignment(
        spoken, label, str(ROOT / "public"), voice=VOICE, rate=RATE, pitch=None))
    if not name:
        raise SystemExit(f"{style}: no voiceover was produced")
    props["theme"].update(motionStyle=style, seed=seed, musicTrack=track)
    props.update(voiceoverUrl=name, subtitles=words)
    OUT.mkdir(parents=True, exist_ok=True)
    props_path.write_text(json.dumps(props, indent=1, ensure_ascii=False) + "\n")
    secs = sum(s["durationInFrames"] for s in scenes) / 30
    print(f"[{style}] narrated {fixture}: {len(scenes)} scenes, {secs:.1f}s, {len(words)} words -> "
          f"{props_path.relative_to(ROOT)}")
    return props_path


def render(style: str, props_path: Path, concurrency: int, scale: float) -> Path:
    out = OUT / f"{style}.mp4"
    cmd = ["npx", "remotion", "render", "src/remotion/index.ts", "MyComp", str(out),
           f"--props={props_path}", "--overwrite", f"--concurrency={concurrency}"]
    if scale != 1:
        cmd.append(f"--scale={scale}")
    if style in WEBGL_STYLES:
        cmd.append("--gl=swangle")
    print(f"[{style}] rendering -> {out.relative_to(ROOT)}")
    subprocess.run(cmd, cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    return out


def main_cli():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("styles", nargs="*", help="style ids (default: all six)")
    ap.add_argument("--render", action="store_true", help="also render the mp4")
    ap.add_argument("--force", action="store_true", help="re-synthesize narration even if props exist")
    ap.add_argument("--seed", action="append", default=[], metavar="STYLE=N", help="override a style's seed")
    ap.add_argument("--concurrency", type=int, default=4)
    ap.add_argument("--scale", type=float, default=1.0, help="0.5 for a quick look; 1 for review")
    args = ap.parse_args()

    styles = args.styles or list(SAMPLES)
    unknown = [s for s in styles if s not in SAMPLES]
    if unknown:
        raise SystemExit(f"unknown style(s): {', '.join(unknown)}")
    seeds = {s: SAMPLES[s][2] for s in SAMPLES}
    for pair in args.seed:
        style, _, n = pair.partition("=")
        if style not in SAMPLES or not n.isdigit():
            raise SystemExit(f"bad --seed {pair!r} (want STYLE=N)")
        seeds[style] = int(n)

    for style in styles:
        props_path = build_props(style, seeds[style], args.force)
        if args.render:
            render(style, props_path, args.concurrency, args.scale)


if __name__ == "__main__":
    main_cli()
