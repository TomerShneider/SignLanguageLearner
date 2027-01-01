"""Turns videos of signs into recordings that evaluate.js can score.

    python tools/extract_points.py videos/ recordings.json [--condition tilted|dark]

Each video shows one sign and is named after it: <sign>__<anything>.mp4, such as mom__anna2.mp4.
Signs that are not taught are welcome: they show how often the page is fooled.

The output has the same format as the file that learners export from the page (see attempts.js).
This follows tracker.js step by step, with the Python version of the same MediaPipe models.
"""
import argparse
import base64
import json
from functools import partial
from multiprocessing import Pool
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

SIZE = 480  # like the page, which looks at a square of this many pixels
FPS = 15
MISSING = -32768

# The order of the 543 points, as in points.js.
FACE, LEFT_HAND, BODY, RIGHT_HAND = 0, 468, 489, 522
LEFT_SHOULDER, RIGHT_SHOULDER = BODY + 11, BODY + 12
WRISTS = {LEFT_HAND: BODY + 15, RIGHT_HAND: BODY + 16}


# --- Conditions: what a less than perfect camera would see ---

def tilted(image, _index):
    """The camera stands to the side and is not level."""
    matrix = cv2.getRotationMatrix2D((240, 200), 6, 1)
    matrix[0] *= 0.72
    matrix[1] *= 1.05
    matrix[0, 1] += 0.12
    matrix[:, 2] += (240 - 240 * 0.72, 220 - 200 * 1.05)
    return cv2.warpAffine(image, matrix, (SIZE, SIZE), borderMode=cv2.BORDER_REPLICATE)


def dark(image, index):
    """A room with little light, and the noise that cameras add to it."""
    noise = np.random.default_rng(index).normal(0, 9, image.shape)
    return np.clip(image * 0.22 + noise, 0, 255).astype(np.uint8)


CONDITIONS = {"normal": lambda image, _index: image, "tilted": tilted, "dark": dark}


# --- The steps of tracker.js ---

def brighten_if_dark(image):
    thumbnail = cv2.resize(image, (16, 16), interpolation=cv2.INTER_AREA).mean(axis=2)
    brightness = np.sort(thumbnail, axis=None)[int(thumbnail.size * 0.99)]
    if brightness >= 70:
        return image
    factor = min(5, 150 / max(1, brightness))
    small = cv2.resize(image, (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)
    return cv2.resize(np.clip(small * factor, 0, 255).astype(np.uint8), (SIZE, SIZE))


def track(image, holistic, hand_finder):
    frame = np.full((543, 3), np.nan, np.float32)
    found = holistic.process(image)
    parts = [(found.face_landmarks, FACE, 468), (found.left_hand_landmarks, LEFT_HAND, 21),
             (found.pose_landmarks, BODY, 33), (found.right_hand_landmarks, RIGHT_HAND, 21)]
    for landmarks, start, count in parts:
        if landmarks:
            frame[start:start + count] = as_array(landmarks)[:count]

    width = abs(frame[LEFT_SHOULDER, 0] - frame[RIGHT_SHOULDER, 0])
    belly = (frame[LEFT_SHOULDER, 1] + frame[RIGHT_SHOULDER, 1]) / 2 + width * 1.15
    lost = [hand for hand, wrist in WRISTS.items() if np.isnan(frame[hand, 0]) and frame[wrist, 1] < min(0.98, belly)]
    if lost:
        for landmarks in hand_finder.process(image).multi_hand_landmarks or []:
            points = as_array(landmarks)
            distance = {hand: np.hypot(*(points[0, :2] - frame[wrist, :2])) for hand, wrist in WRISTS.items()}
            nearest = min(distance, key=distance.get)
            if np.isnan(frame[nearest, 0]) and distance[nearest] < width * 0.45:
                frame[nearest:nearest + 21] = points
    return frame


def as_array(landmarks):
    return np.array([(p.x, p.y, p.z) for p in landmarks.landmark], np.float32)


# --- Videos ---

def read_video(path):
    """The centre square of the video, FPS times a second."""
    video = cv2.VideoCapture(str(path))
    step = (video.get(cv2.CAP_PROP_FPS) or FPS) / FPS
    index, wanted = 0, 0.0
    while True:
        ok, image = video.read()
        if not ok:
            return
        if index >= wanted - 1e-6:
            wanted += step
            height, width = image.shape[:2]
            side = min(height, width)
            top, left = (height - side) // 2, (width - side) // 2
            yield cv2.resize(image[top:top + side, left:left + side], (SIZE, SIZE))
        index += 1


def record(path, condition):
    solutions = mp.solutions
    with solutions.holistic.Holistic(model_complexity=1) as holistic, \
            solutions.hands.Hands(max_num_hands=2, min_detection_confidence=0.4, min_tracking_confidence=0.4) as hand_finder:
        frames = []
        for index, image in enumerate(read_video(path)):
            image = brighten_if_dark(CONDITIONS[condition](image, index))
            frames.append(track(cv2.cvtColor(image, cv2.COLOR_BGR2RGB), holistic, hand_finder))
    points = np.array(frames, np.float32).reshape(-1)
    whole = np.where(np.isnan(points), MISSING, np.clip(np.round(points * 10000), -32767, 32767)).astype("<i2")
    return {"asked": path.stem.split("__")[0], "name": path.stem, "fps": FPS, "frames": len(frames),
            "points": base64.b64encode(whole.tobytes()).decode()}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("videos", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--condition", choices=CONDITIONS, default="normal")
    options = parser.parse_args()

    cv2.setNumThreads(1)
    videos = sorted(options.videos.glob("*.mp4"))
    with Pool(maxtasksperchild=8) as pool:  # MediaPipe keeps memory, so start afresh now and then
        tries = pool.map(partial(record, condition=options.condition), videos, chunksize=1)
    options.output.write_text(json.dumps({"format": 1, "tries": tries}))
    print(f"{len(tries)} recordings written to {options.output}")


if __name__ == "__main__":
    main()
