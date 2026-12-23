"""Hand-made vectors so that attention has something to find. Dimensions: animal, thing, tired, wide, refers-back."""
VEC = {"the": [.1, .1, 0, 0, 0], "animal": [2, 0, .3, 0, 0], "did": [0, 0, 0, 0, .1], "not": [0, 0, 0, 0, .1], "cross": [.1, .2, 0, .2, 0], "street": [0, 2, 0, .4, 0],
       "because": [0, 0, 0, 0, .1], "it": [.6, .6, 0, 0, 1], "was": [0, 0, .1, .1, 0], "too": [0, 0, .1, .1, 0], "tired": [1.6, 0, 1, 0, 0], "wide": [0, 1.6, 0, 1, 0]}
def vectors(text): return [VEC.get(w, [.1] * 5) for w in text.lower().split()]
