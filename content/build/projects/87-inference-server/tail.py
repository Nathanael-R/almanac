"""percentile, as in the monitoring project."""
import math


def percentile(values, p): return sorted(values)[max(0, math.ceil(p / 100 * len(values)) - 1)]
