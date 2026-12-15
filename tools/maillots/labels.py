import cv2, numpy as np
def label_map(img, palette, values, bg=0):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    pal = cv2.cvtColor(np.array([[c[::-1] for c in palette]], np.uint8), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    d = np.stack([np.sqrt(((lab - c) ** 2).sum(axis=2)) for c in pal], axis=2)
    idx = d.argmin(axis=2)
    out = np.full(idx.shape, bg, np.float32)
    for i, v in enumerate(values): out[idx == i] = v
    return out
