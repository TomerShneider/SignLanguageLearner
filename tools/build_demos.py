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
NOSE, MOUTH = 0, slice(9, 11)
CHIN_BELOW_MOUTH = 0.9  # compared with the distance from the nose to the mouth
HAND = slice(-21, None)

# x and y were each stored from 0 to 1, although the videos were 3 wide by 4 high. Without this, people look too wide.
WIDTH_TO_HEIGHT = 0.75

# In the recordings of MOM and WATER the tracker lost fingers, and the demo taught the wrong hand. There the arm and the
# timing are recorded, but the hand is placed by place_hand(). Everything about it is in lengths of the palm.
AWAY = 0.14  # how far from the chin the hand starts, in shoulder widths
PALM_LENGTH = 0.34  # in shoulder widths
TILT = -12  # degrees. The fingers lean a little away from the face.

# Points within the hand.
WRIST, THUMB_TIP, INDEX_TIP = 0, 4, 8

# The right hand with the fingers up: where each finger starts, its direction in degrees (0 is straight up, more is towards
# the thumb), and its length. The palm faces sideways in both signs, so the camera sees it narrower than it is.
SEEN_WIDTH = 0.72
PALM = {"index": (0.28, -0.98), "middle": (0.04, -1.02), "ring": (-0.19, -0.95), "pinky": (-0.40, -0.82)}
LENGTHS = {"index": 0.85, "middle": 0.95, "ring": 0.87, "pinky": 0.68}
JOINTS = (0, 0.48, 0.78, 1)  # where the joints are along a straight finger
OPEN_HAND = {  # the palm faces sideways, so the fingers fan out away from the face and the pinky is the lowest
    "thumb": [(0.30, -0.22), (0.62, -0.46), (0.88, -0.66), (1.12, -0.82)],
    "index": 10, "middle": -8, "ring": -26, "pinky": -46,
}
W_HAND = {  # the thumb holds the pinky down
    "thumb": [(0.30, -0.22), (0.44, -0.46), (0.24, -0.62), (-0.06, -0.62)],
    "index": 17, "middle": 1, "ring": -15, "pinky": [(-0.40, -0.82), (-0.42, -1.06), (-0.28, -0.84), (-0.16, -0.62)],
}


def read_demo(path, word):
    frames = np.load(path, allow_pickle=False)["kp"].astype(float).round(3)
    centre = (frames[:, LEFT_SHOULDER, 0] + frames[:, RIGHT_SHOULDER, 0]) / 2
    frames[:, :, 0] = centre[:, None] + (frames[:, :, 0] - centre[:, None]) * WIDTH_TO_HEIGHT
    frames = np.delete(frames, LEFT_HAND, axis=1)  # all the words are signed with the right hand
    if word == "mom":
        place_hand(frames, OPEN_HAND, THUMB_TIP, away=arrive)
    if word == "water":
        place_hand(frames, W_HAND, INDEX_TIP, away=tap)
    return [[[round(x, 3), round(y, 3)] for x, y in frame] for frame in frames.tolist()]


def arrive(part):
    """Touches the chin and stays there. A hand that bounces away from it says GRANDMA. `part` is the time, from 0 to 1."""
    return max(0, 1 - part * 4)


def tap(part):
    """Touches the chin once. The demo repeats it."""
    return 1 - np.sin(np.pi * part)


def place_hand(frames, shape, touching, away):
    """Gives every frame this hand, with one fingertip on the chin or a little away from it."""
    width = np.median(np.linalg.norm(frames[:, LEFT_SHOULDER] - frames[:, RIGHT_SHOULDER], axis=1))
    hand = hand_of(shape) * PALM_LENGTH * width
    outwards = (hand[WRIST] - hand[touching]) / np.linalg.norm(hand[WRIST] - hand[touching]) * AWAY * width
    for i, frame in enumerate(frames):
        mouth = frame[MOUTH].mean(axis=0)
        chin = mouth + (mouth - frame[NOSE]) * CHIN_BELOW_MOUTH
        moved = hand - hand[touching] + chin + outwards * away(i / (len(frames) - 1))
        frame[RIGHT_WRIST] += moved[WRIST] - frame[HAND][WRIST]
        frame[HAND] = moved


def hand_of(shape):
    """The 21 points of a hand, around its wrist."""
    points = [(0, 0), *shape["thumb"]]
    for finger, base in PALM.items():
        pose = shape[finger]
        if isinstance(pose, list):
            points += pose
            continue
        angle = np.radians(pose)
        points += [(base[0] + np.sin(angle) * LENGTHS[finger] * part, base[1] - np.cos(angle) * LENGTHS[finger] * part)
                   for part in JOINTS]
    turn = np.radians(TILT)
    return np.array(points) * [SEEN_WIDTH, 1] @ np.array([[np.cos(turn), np.sin(turn)], [-np.sin(turn), np.cos(turn)]])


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
