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

LEFT_SHOULDER, RIGHT_SHOULDER = 11, 12
RIGHT_WRIST = slice(16, 23, 2)  # with the three points next to it that the body has on the hand
LEFT_HAND = slice(25, 46)

# x and y were each stored from 0 to 1, although the videos were 3 wide by 4 high. Without this, people look too wide.
WIDTH_TO_HEIGHT = 0.75

# Where the tracker lost a finger, the demo would teach the wrong hand. These two recordings are corrected.
MOM_FRAMES = 7  # later the tracker lost the thumb, which has to touch the chin
WATER_FAN = {"middle": 24, "ring": 46}  # degrees between the index finger and the other raised fingers of the W
WATER_AWAY = 0.2  # in shoulder widths. The recorded hand rests on the chin, but the sign is a tap.

# Points within the hand.
WRIST = 0
THUMB, INDEX, MIDDLE, RING, PINKY = ([1 + 4 * finger + joint for joint in range(4)] for finger in range(5))


def read_demo(path, word):
    frames = np.load(path, allow_pickle=False)["kp"].astype(float).round(3)
    centre = (frames[:, LEFT_SHOULDER, 0] + frames[:, RIGHT_SHOULDER, 0]) / 2
    frames[:, :, 0] = centre[:, None] + (frames[:, :, 0] - centre[:, None]) * WIDTH_TO_HEIGHT
    frames = np.delete(frames, LEFT_HAND, axis=1)  # all the words are signed with the right hand
    if word == "mom":
        frames = frames[:MOM_FRAMES]
    if word == "water":
        for frame in frames:
            raise_three_fingers(frame[-21:])
        tap_the_chin(frames)
    return [[[round(x, 3), round(y, 3)] for x, y in frame] for frame in frames.tolist()]


def tap_the_chin(frames):
    """Starts and ends with the hand a little away from the chin, and touches it in the middle."""
    for i, frame in enumerate(frames):
        hand = frame[-21:]
        away = hand[WRIST] - hand[INDEX[3]]
        away *= WATER_AWAY * np.linalg.norm(frame[LEFT_SHOULDER] - frame[RIGHT_SHOULDER]) / np.linalg.norm(away)
        part = 1 - np.sin(np.pi * i / (len(frames) - 1))
        for points in (hand, frame[RIGHT_WRIST]):
            points += away * part


def raise_three_fingers(hand):
    """Turns the hand into a W. The index finger stays where it was recorded, because it touches the chin."""
    along = hand[INDEX[3]] - hand[INDEX[0]]
    for finger, degrees in ((MIDDLE, WATER_FAN["middle"]), (RING, WATER_FAN["ring"])):
        angle = np.radians(-degrees)  # away from the thumb
        turned = np.array([along[0] * np.cos(angle) - along[1] * np.sin(angle),
                           along[0] * np.sin(angle) + along[1] * np.cos(angle)])
        for joint, part in zip(finger[1:], (0.45, 0.75, 1)):
            hand[joint] = hand[finger[0]] + turned * part

    # The pinky is folded, and the thumb lies over it. Both are hidden behind the palm.
    palm = (hand[WRIST] + hand[INDEX[0]]) / 2
    for joint, part in zip(PINKY[1:], (0.6, 0.9, 1)):
        hand[joint] = hand[PINKY[0]] + (palm - hand[PINKY[0]]) * part
    hand[THUMB[0]] += (palm - hand[THUMB[0]]) * 0.35
    for joint, part in zip(THUMB[1:], (0.3, 0.7, 1)):
        hand[joint] = hand[THUMB[0]] + (palm - hand[THUMB[0]]) * part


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
