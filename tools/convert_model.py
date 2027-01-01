"""Makes signs.onnx, the recognition model in the form that the page can run.

    python tools/convert_model.py model.tflite signs.onnx

The input is the TensorFlow Lite model of hoyso48's winning solution (see LICENSE-NOTICE.txt).
The large weights are stored as 16-bit numbers, which halves the download. The model still calculates in 32 bits.
"""
import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import onnx
import onnxruntime
import tensorflow as tf
from onnx import TensorProto, helper, numpy_helper

LARGE = 500  # smaller weights are not worth shrinking


def convert(tflite_path):
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder, "model.onnx")
        subprocess.run([sys.executable, "-m", "tf2onnx.convert", "--tflite", tflite_path, "--opset", "17",
                        "--output", output], check=True)
        return onnx.load(output)


def shrink_weights(model):
    graph = model.graph
    casts = []
    for weight in list(graph.initializer):
        if weight.data_type != TensorProto.FLOAT or np.prod(weight.dims) <= LARGE:
            continue
        small = numpy_helper.from_array(numpy_helper.to_array(weight).astype(np.float16), weight.name + "_h")
        graph.initializer.remove(weight)
        graph.initializer.append(small)
        casts.append(helper.make_node("Cast", [small.name], [weight.name], to=TensorProto.FLOAT))
    nodes = casts + list(graph.node)
    del graph.node[:]
    graph.node.extend(nodes)


def largest_difference(tflite_path, onnx_path):
    """Gives both models the same made-up signs, of several lengths and with missing hands."""
    original = tf.lite.Interpreter(str(tflite_path)).get_signature_runner()
    converted = onnxruntime.InferenceSession(onnx_path)
    input_name = converted.get_inputs()[0].name
    random = np.random.default_rng(0)
    differences = []
    for length in (1, 9, 40):
        sign = random.random((length, 543, 3), np.float32)
        sign[:length // 2, 468:489] = np.nan  # the left hand
        sign[:, 522:] = np.nan  # the right hand
        expected = original(inputs=sign)["outputs"]
        differences.append(np.abs(expected - converted.run(None, {input_name: sign})[0]).max())
    return max(differences)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tflite", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()

    model = convert(options.tflite)
    shrink_weights(model)
    onnx.save(model, options.output)
    difference = largest_difference(options.tflite, options.output)
    print(f"Largest difference between the scores of the two models: {difference:.4f}")
    if difference > 0.05:
        sys.exit("The converted model does not behave like the original.")


if __name__ == "__main__":
    main()
