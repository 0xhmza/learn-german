"""Regenerate the original B2 listening tracks from their transcripts."""

import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from piper import PiperVoice, SynthesisConfig


GRAMMAR = Path(__file__).resolve().parents[1]
OUTPUT = GRAMMAR / "listening-audio"
RATE = 22050
MODEL_NAMES = {"Kerstin": "de_DE-kerstin-low", "Thorsten": "de_DE-thorsten-medium"}


def load_voice(path):
    voice = PiperVoice.load(path)
    ids = voice.config.phoneme_id_map
    if "\u0327" not in ids and "\u00e7" in ids:
        phonemize = voice.phonemize

        def combine_cedilla(text):
            sentences = []
            for sentence in phonemize(text):
                tokens = []
                for phoneme in sentence:
                    # eSpeak emits c + cedilla. Older German voices map the pair as one token.
                    if phoneme == "\u0327" and tokens and tokens[-1] == "c":
                        tokens[-1] = "\u00e7"
                    else:
                        tokens.append(phoneme)
                sentences.append(tokens)
            return sentences

        voice.phonemize = combine_cedilla
    return voice


def speak(voice, text):
    config = SynthesisConfig(length_scale=1.02, volume=0.9)
    chunks = list(voice.synthesize(text, syn_config=config))
    parts = []
    for chunk in chunks:
        samples = chunk.audio_int16_array
        if chunk.sample_rate != RATE:
            positions = np.arange(round(len(samples) * RATE / chunk.sample_rate))
            samples = np.interp(positions * chunk.sample_rate / RATE, np.arange(len(samples)), samples)
        parts.append(samples.astype("<i2", copy=False))
    return np.concatenate(parts)


def render(scene, voices):
    pause = np.zeros(round(scene.get("linePause", 0.4) * RATE), dtype="<i2")
    track = [np.zeros(round(0.4 * RATE), dtype="<i2")]
    offset = len(track[0])
    segments = []
    for line in scene["lines"]:
        spoken = speak(voices[line["voice"]], line["text"])
        track.extend((spoken, pause))
        segments.append([round(offset / RATE, 4), round((offset + len(spoken)) / RATE, 4)])
        offset += len(spoken) + len(pause)
    output = OUTPUT / f"{scene['id']}.mp3"
    temporary = output.with_suffix(".tmp.mp3")
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "s16le",
         "-ar", str(RATE), "-ac", "1", "-i", "pipe:0", "-codec:a", "libmp3lame",
         "-b:a", "32k", str(temporary)],
        input=np.concatenate(track).tobytes(),
        check=True,
    )
    temporary.replace(output)
    print(f"{output.name} {offset / RATE:.1f}s", flush=True)
    return segments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=GRAMMAR.parent / ".models" / "piper")
    args = parser.parse_args()
    voices = {name: load_voice(args.models / f"{model}.onnx") for name, model in MODEL_NAMES.items()}
    course = json.loads((GRAMMAR / "content" / "listening-b2.json").read_text(encoding="utf-8"))
    scenes = [scene for chapter in course["chapters"] for scene in chapter["scenes"]] + course["assessment"]
    timings = {scene["id"]: render(scene, voices) for scene in scenes}
    (OUTPUT / "b2-timings.json").write_text(json.dumps(timings, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

