"""Makes demos.json, the movements that the demo figure plays.

    python tools/build_demos.py recordings/ demos.json

Each recording is a .npz file named <sign>__<anything>.npz. Its array "kp" holds [x, y] for 67 points per frame:
25 of the body, 21 of the left hand and 21 of the right hand, all in MediaPipe's order.
The recordings of the 15 words come from the folder samvaad/sign_library/asl in github.com/Gulshan-heap/sign-language,
which took them from Google Isolated Sign Language Recognition (CC BY 4.0). Only signs that appear in words.js are used.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np

from corrections import CORRECTIONS, LEFT_SHOULDER, NOSE, RIGHT_SHOULDER

LEFT_HAND = slice(25, 46)

# x and y were each stored from 0 to 1, although the videos were 3 wide by 4 high. Without this, people look too wide.
WIDTH_TO_HEIGHT = 0.75


def read_demo(path, word):
    frames = np.load(path, allow_pickle=False)["kp"].astype(float)
    centre = (frames[:, LEFT_SHOULDER, 0] + frames[:, RIGHT_SHOULDER, 0]) / 2
    frames[:, :, 0] = centre[:, None] + (frames[:, :, 0] - centre[:, None]) * WIDTH_TO_HEIGHT
    frames = np.delete(frames, LEFT_HAND, axis=1)  # all the words are signed with the right hand
    if word in CORRECTIONS:
        frames = CORRECTIONS[word](frames)
    return [[[round(x, 3), round(y, 3)] for x, y in normalise(frame).tolist()] for frame in frames]


def normalise(frame):
    """The same size and place for everyone: the nose is at y = 0, the middle of the shoulders at x = 0, and they are 1 apart."""
    left, right = frame[LEFT_SHOULDER], frame[RIGHT_SHOULDER]
    return (frame - [(left[0] + right[0]) / 2, frame[NOSE][1]]) / np.linalg.norm(left - right)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("recordings", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()

    words = re.findall(r"\bid: '(\w+)'", Path(__file__).parents[1].joinpath("words.js").read_text(encoding="utf-8"))
    recordings = {path.stem.split("__")[0]: path for path in options.recordings.glob("*.npz")}
    demos = {word: read_demo(recordings[word], word) for word in words}
    lines = [f"{json.dumps(sign)}:{json.dumps(frames, separators=(',', ':'))}" for sign, frames in demos.items()]
    options.output.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")
    print(f"{len(demos)} demos written to {options.output}")


if __name__ == "__main__":
    main()
