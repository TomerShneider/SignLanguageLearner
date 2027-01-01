"""Corrects the recorded movements where they would teach a sign wrongly. Used by build_demos.py.

The recordings are short and the tracker lost fingers in some of them. Compared with other signers, some movements are
much too small to be noticed, and some hands are not in the right shape. Each function below fixes one sign.
The arm, the body and most hands stay as they were recorded.

Places and distances are in shoulder widths. "Out" is away from the face, towards the signing arm.
A hand that is drawn here is described in lengths of its palm, with x towards the thumb and y down, around the wrist.
"""
import numpy as np

NOSE, MOUTH = 0, slice(9, 11)
LEFT_SHOULDER, RIGHT_SHOULDER, RIGHT_ELBOW = 11, 12, 14
RIGHT_WRIST = slice(16, 23, 2)  # with the three points next to it that the body has on the hand
HAND = slice(-21, None)

# Points within the hand.
WRIST, THUMB_TIP, INDEX_TIP = 0, 4, 8
PALM = [0, 5, 9, 13, 17]

PALM_LENGTH = 0.34
OUT = np.array([-1, 0])  # the right hand is on the left side of the picture
DOWN = np.array([0, 1])


# ---------- Hands ----------

# Where each finger starts, and how long it is.
BASES = {"index": (0.28, -0.98), "middle": (0.04, -1.02), "ring": (-0.19, -0.95), "pinky": (-0.40, -0.82)}
LENGTHS = {"index": 0.85, "middle": 0.95, "ring": 0.87, "pinky": 0.68}
JOINTS = (0, 0.48, 0.78, 1)  # where the joints are along a straight finger

# A straight finger is a direction in degrees: 0 is straight up, more is towards the thumb. A bent one is four points.
OPEN = {  # the palm faces sideways, so the fingers fan out away from the face and the pinky is the lowest
    "thumb": [(0.30, -0.22), (0.62, -0.46), (0.88, -0.66), (1.12, -0.82)],
    "index": 10, "middle": -8, "ring": -26, "pinky": -46,
}
FLAT = {
    "thumb": [(0.30, -0.22), (0.56, -0.48), (0.66, -0.76), (0.68, -1.00)],
    "index": 3, "middle": 1, "ring": -2, "pinky": -6,
}
W = {  # the thumb holds the pinky down
    "thumb": [(0.30, -0.22), (0.44, -0.46), (0.24, -0.62), (-0.06, -0.62)],
    "index": 17, "middle": 1, "ring": -15, "pinky": [(-0.40, -0.82), (-0.42, -1.06), (-0.28, -0.84), (-0.16, -0.62)],
}
CUP = {  # a hand around a glass
    "thumb": [(0.30, -0.22), (0.68, -0.34), (0.98, -0.44), (1.22, -0.58)],
    "index": [(0.28, -0.98), (0.52, -1.30), (0.86, -1.40), (1.14, -1.28)],
    "middle": [(0.04, -1.02), (0.30, -1.42), (0.70, -1.58), (1.02, -1.48)],
    "ring": [(-0.19, -0.95), (0.00, -1.38), (0.40, -1.62), (0.74, -1.60)],
    "pinky": [(-0.40, -0.82), (-0.30, -1.20), (0.02, -1.48), (0.34, -1.52)],
}


def draw_hand(shape, seen_width=1, turn=0):
    """The 21 points of a hand. A palm that faces sideways is seen narrower. `turn` is in degrees, towards the thumb."""
    points = [(0, 0), *shape["thumb"]]
    for finger, (x, y) in BASES.items():
        if isinstance(shape[finger], list):
            points += shape[finger]
        else:
            angle, length = np.radians(shape[finger]), LENGTHS[finger]
            points += [(x + np.sin(angle) * length * part, y - np.cos(angle) * length * part) for part in JOINTS]
    return rotate(np.array(points) * [seen_width, 1], turn)


def rotate(points, degrees):
    angle = np.radians(degrees)
    return points @ np.array([[np.cos(angle), np.sin(angle)], [-np.sin(angle), np.cos(angle)]])


# ---------- Tools ----------

def shoulder_width(frames):
    return np.median(np.linalg.norm(frames[:, LEFT_SHOULDER] - frames[:, RIGHT_SHOULDER], axis=1))


def put_hand(frame, hand):
    """Replaces the hand, and lets the arm follow."""
    moved = hand[WRIST] - frame[HAND][WRIST]
    frame[RIGHT_WRIST] += moved
    frame[RIGHT_ELBOW] += moved * 0.35
    frame[HAND] = hand


def move_hand(frame, offset):
    put_hand(frame, frame[HAND] + offset)


def touch(frame, hand, tip, spot):
    """Puts this hand so that one of its fingertips is at the spot."""
    put_hand(frame, hand - hand[tip] + spot)


def chin(frame):
    mouth = frame[MOUTH].mean(axis=0)
    return mouth + (mouth - frame[NOSE]) * 0.9


def forehead(frame):
    return frame[NOSE] - (frame[MOUTH].mean(axis=0) - frame[NOSE]) * 2.7


def stretch(frames, count):
    """The same movement in more frames."""
    at = np.linspace(0, len(frames) - 1, count)
    low = np.floor(at).astype(int)
    high = np.minimum(low + 1, len(frames) - 1)
    return frames[low] + (frames[high] - frames[low]) * (at - low)[:, None, None]


def enlarge(frames, across, along):
    """Makes the path of the hand larger around its middle."""
    path = frames[:, HAND][:, PALM].mean(axis=1)
    for frame, offset in zip(frames, (path - path.mean(axis=0)) * [across - 1, along - 1]):
        move_hand(frame, offset)


def drift(frames, start, end):
    """Moves the hand by (out, down) at the start, and gradually by another (out, down) until the end."""
    width = shoulder_width(frames)
    for frame, part in zip(frames, times(frames)):
        out, down = np.array(start) + (np.array(end) - start) * part
        move_hand(frame, (OUT * out + DOWN * down) * width)


def times(frames):
    return np.linspace(0, 1, len(frames))


def smooth(part):
    """From 0 to 1, starting and ending gently."""
    part = np.clip(part, 0, 1)
    return part * part * (3 - 2 * part)


# ---------- Signs ----------

def hello(frames):
    """A salute needs a flat hand. The recorded one is curled."""
    size = PALM_LENGTH * shoulder_width(frames)
    for frame, part in zip(frames, times(frames)):
        put_hand(frame, draw_hand(FLAT, 0.85, turn=26 - 26 * smooth(part * 1.5 - 0.5)) * size + frame[HAND][WRIST])
    return frames


def thankyou(frames):
    """The recording ends when the hand leaves the chin. It goes on down and forward, towards the one who is thanked."""
    AWAY = 8  # frames
    width = shoulder_width(frames)
    frames = np.concatenate([frames, np.repeat(frames[-1:], AWAY, axis=0)])
    for i, frame in enumerate(frames[-AWAY:], start=1):
        part = smooth(i / AWAY)
        hand = (frame[HAND] - frame[HAND][WRIST]) * (1 + 0.15 * part)  # nearer to us, so larger
        put_hand(frame, hand + frame[HAND][WRIST] + (OUT * 0.12 + DOWN * 0.34) * part * width)
    return frames


def please(frames):
    """Circles on the chest. The recorded circle is small and crooked."""
    return circle(frames, out=0.1, down=0.8, across=0.12, along=0.13)


def happy(frames):
    """Brushes up the chest twice. The recorded strokes are a quarter as long as those of other signers.
    On the way up the hand is closer to the middle than on the way down. The other way round it says PLEASE."""
    return circle(frames, out=0.13, down=0.84, across=-0.05, along=0.22)


def circle(frames, out, down, across, along):
    """Moves the recorded flat hand around a place on the chest, twice. `across` and `along` are how far it goes."""
    TIMES, FRAMES = 2, 19
    width = shoulder_width(frames)
    flat = frames[len(frames) // 2][HAND].copy()
    flat -= flat[PALM].mean(axis=0)
    frames = stretch(frames[1:], FRAMES)  # in the first one the hand is not open yet
    for frame, part in zip(frames, times(frames)):
        turn = 2 * np.pi * TIMES * part
        place = OUT * (out + across * np.sin(turn)) + DOWN * (down + along * np.cos(turn))
        put_hand(frame, flat + frame[NOSE] + place * width)
    return frames


def yes(frames):
    """A fist that nods like a head. The recorded nod is too small to notice, and hides the mouth."""
    STRONGER = 1.8
    hands = np.array([frame[HAND] - frame[HAND][WRIST] for frame in frames])
    stronger = hands.mean(axis=0) + (hands - hands.mean(axis=0)) * STRONGER
    enlarge(frames, 1.5, STRONGER)
    for frame, recorded, hand in zip(frames, hands, stronger):
        put_hand(frame, with_lengths_of(recorded, hand) + frame[HAND][WRIST])
    drift(frames, (0, 0.3), (0, 0.3))
    return frames


def with_lengths_of(recorded, hand):
    """Turns every bone as in `hand`, and keeps it as long as it was recorded."""
    result = np.zeros_like(hand)
    for point in range(1, len(hand)):
        before = WRIST if point % 4 == 1 else point - 1  # every finger has four points
        bone = hand[point] - hand[before]
        length = np.linalg.norm(recorded[point] - recorded[before])
        result[point] = result[before] + bone / max(np.linalg.norm(bone), 1e-6) * length
    return result


def mom(frames):
    """An open hand with the thumb on the chin. It stays there: a hand that bounces away says GRANDMA."""
    return open_hand_at(frames, chin)


def dad(frames):
    """The same hand as MOM, at the forehead."""
    return open_hand_at(frames, forehead)


def open_hand_at(frames, place):
    width = shoulder_width(frames)
    hand = draw_hand(OPEN, 0.72, turn=-8) * PALM_LENGTH * width
    for frame, part in zip(frames, times(frames)):
        away = (OUT + DOWN) * 0.1 * (1 - smooth(part * 4))
        touch(frame, hand, THUMB_TIP, place(frame) + away * width)
    return frames


def drink(frames):
    """The recorded hand rests at the mouth. Here it holds a glass and tips it."""
    width = shoulder_width(frames)
    for frame, part in zip(frames, times(frames)):
        hand = draw_hand(CUP, 0.7, turn=-30 + 42 * smooth(part * 1.8 - 0.35)) * PALM_LENGTH * width
        away = (OUT * 0.05 + DOWN * 0.16) * (1 - smooth(part * 3.5))
        touch(frame, hand, THUMB_TIP, chin(frame) + (away - DOWN * 0.03) * width)
    return frames


def water(frames):
    """A W that taps the chin. The demo repeats the tap."""
    width = shoulder_width(frames)
    hand = draw_hand(W, 0.72, turn=-6) * PALM_LENGTH * width
    for frame, part in zip(frames, times(frames)):
        away = (OUT * 0.03 + DOWN * 0.14) * (1 - np.sin(np.pi * part))
        touch(frame, hand, INDEX_TIP, chin(frame) + away * width)
    return frames


def hungry(frames):
    """Starts higher on the chest, and without the first hand, which is not in shape yet."""
    frames = frames[1:]
    drift(frames, (-0.1, -0.16), (-0.1, 0))
    return frames


def sad(frames):
    """The hand passes in front of the face, not next to it."""
    drift(frames, (-0.22, 0), (-0.26, 0))
    return frames


def home(frames):
    """Touches the cheek near the mouth, lifts off, and touches it again near the ear."""
    width = shoulder_width(frames)
    drift(frames, (-0.1, 0), (0, -0.04))
    for frame, part in zip(frames, times(frames)):
        move_hand(frame, (OUT * 0.1 + DOWN * 0.04) * np.sin(np.pi * part) ** 2 * width)
    return frames


def sleep(frames):
    """Comes down the whole face, and slowly enough to see the fingers close."""
    frames = stretch(frames, 11)
    drift(frames, (-0.1, -0.05), (-0.18, 0.16))
    return frames


CORRECTIONS = {correct.__name__: correct for correct in (
    hello, thankyou, please, yes, mom, dad, drink, water, hungry, happy, sad, home, sleep,
)}
