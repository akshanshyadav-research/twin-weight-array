"""The six workloads of the letter (Fig. 5): the matrix products of their layers, and how each of them is cut into pieces for the test circuits.

A layer multiplies X (T rows x K inputs) by W (K inputs x M outputs).  A circuit takes at most 256 rows at a time, tiles of 64 inputs, and groups of
16 outputs (TWA: 32, because two weights compute).  Larger matrices are cut, smaller ones are filled up with zeros.  Every piece runs as often as it
occurs in the workload, with random INT16 data.

  conv        convolution: T = positions in the output x images, K = inputs of a filter, M = filters
  depthwise   every channel has one filter with 9 inputs.  7 channels share the 64 inputs of a tile, and each of them needs its own output
  fc          fully connected layer: T = tokens or images
  attention   the two matrix products of every head

Only the matrix products are included: no softmax, no normalization, no activation functions, and no output layer over the vocabulary of the language
models."""
from math import ceil


def resnet50(images):
    layers, inputs = [("conv", 112**2 * images, 147, 64, 1)], 64                              # kind, T, K, M, how often
    for width, blocks, size, before in ((64, 3, 56, 56), (128, 4, 28, 56), (256, 6, 14, 28), (512, 3, 7, 14)):
        for i in range(blocks):
            layers += [("conv", (size if i else before)**2 * images, inputs, width, 1), ("conv", size**2 * images, 9 * width, width, 1), ("conv", size**2 * images, width, 4 * width, 1)]
            if i == 0: layers.append(("conv", size**2 * images, inputs, 4 * width, 1))
            inputs = 4 * width
    return layers + [("fc", images, 2048, 1000, 1)]


def mobilenet_v2(images):
    layers, inputs, size = [("conv", 112**2 * images, 27, 32, 1), ("depthwise", 112**2 * images, 9, 32, 1), ("conv", 112**2 * images, 32, 16, 1)], 16, 112
    for wider, width, blocks, stride in ((6, 24, 2, 2), (6, 32, 3, 2), (6, 64, 4, 2), (6, 96, 3, 1), (6, 160, 3, 2), (6, 320, 1, 1)):
        for i in range(blocks):
            layers.append(("conv", size**2 * images, inputs, wider * inputs, 1));  size //= 1 if i else stride
            layers += [("depthwise", size**2 * images, 9, wider * inputs, 1), ("conv", size**2 * images, wider * inputs, width, 1)];  inputs = width
    return layers + [("conv", 49 * images, 320, 1280, 1), ("fc", images, 1280, 1000, 1)]


def transformer(tokens, width, feed_forward, heads, layers):
    h = width // heads
    return ([("fc", tokens, width, width, 4 * layers)] + [("fc", tokens, k, m, layers) for k, m in feed_forward]
            + [("attention", tokens, h, tokens, heads * layers), ("attention", tokens, tokens, h, heads * layers)])


def vit_b16(): return [("conv", 196, 768, 768, 1)] + transformer(197, 768, [(768, 3072), (3072, 768)], 12, 12) + [("fc", 1, 768, 1000, 1)]
def gpt2(tokens): return transformer(tokens, 768, [(768, 3072), (3072, 768)], 12, 12)
def llama2_7b(tokens): return transformer(tokens, 4096, [(4096, 11008), (4096, 11008), (11008, 4096)], 32, 32)
def llama2_7b_new_token(context):                                                             # one new token that attends to all tokens of the context
    return [("fc", 1, 4096, 4096, 4 * 32), ("fc", 1, 4096, 11008, 2 * 32), ("fc", 1, 11008, 4096, 32), ("attention", 1, 128, context, 32 * 32), ("attention", 1, context, 128, 32 * 32)]


WORKLOADS = [("Llama-2-7B", "512 tokens", llama2_7b(512)), ("ViT-B/16", "1 image", vit_b16()), ("GPT-2", "1,024 tokens", gpt2(1024)),
             ("ResNet-50", "1 image", resnet50(1)), ("MobileNetV2", "4 images", mobilenet_v2(4)), ("Llama-2-7B", "1 new token", llama2_7b_new_token(512))]
OUTPUTS = {"base600": 16, "twa": 32}                                                          # the two arrays of Fig. 5 and the outputs of one tile


def multiplications(layer): kind, T, K, M, n = layer;  return T * (9 if kind == "depthwise" else K) * M * n


def cut(layer, array):
    """(rows that are computed together, tiles of 64 inputs, groups of outputs, how often).  Both arrays need at least two tiles per group."""
    kind, T, K, M, n = layer;  parts = ceil(T / 256)
    if kind == "depthwise": return ceil(T / parts), 2, ceil(M / 14), n * parts
    return ceil(T / parts), max(2, ceil(K / 64)), ceil(M / OUTPUTS[array]), n * parts


def real_rows(i):
    """Base-600 takes the rows of X in pairs and fills up an odd number with a row of zeros.  Share of its activation reads that are real rows of workload i."""
    c = [cut(layer, "base600") for layer in WORKLOADS[i][2]]
    return sum(t * b * g * n for t, b, g, n in c) / sum((t + t % 2) * b * g * n for t, b, g, n in c)


def split(n, most, least):
    """n as a sum of numbers between least and most."""
    c = [most] * (n // most) + [n % most] * (n % most > 0)
    if c[-1] < least: c[-2:] = [c[-2] - least + c[-1], least]
    return c


def pieces(array):
    """All runs of the circuit: load = number of the workload, t = rows, b = tiles of 64 inputs, g = groups of outputs, n = how often, gap = pause between tiles.
    With fewer than 8 rows, the circuit pauses 8 logic cycles, because the Accumulator must store a sum before it reads it again.  Loading the weights takes
    longer than this, so the pause does not change the throughput."""
    runs = {}
    for i, (_, _, layers) in enumerate(WORKLOADS):
        for t, b, g, n in (cut(layer, array) for layer in layers):
            if array == "base600": t += t % 2
            for x in split(b, min(8, 2048 // t), 2):                                          # the memories for X and W have 256 KB each
                for y in split(g, 2048 // OUTPUTS[array] // x, 1): runs[t, x, y, i] = runs.get((t, x, y, i), 0) + n
    return [dict(load=i, t=t, b=b, g=g, n=n, gap=8 if t < 8 else 0) for (t, b, g, i), n in sorted(runs.items())]


if __name__ == "__main__":
    for name, size, layers in WORKLOADS: print(f"{name + ', ' + size:26}{sum(map(multiplications, layers)) / 1e9:10.2f} billion multiplications")
    for array in OUTPUTS: print(f"{array:8} {len(pieces(array))} runs, {sum(p['n'] for p in pieces(array)):,} matrix products")
