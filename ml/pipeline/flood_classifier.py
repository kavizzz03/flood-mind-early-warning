def classify(level,
             alert,
             minor,
             major):

    if level >= major:
        return "Major Flood"

    if level >= minor:
        return "Minor Flood"

    if level >= alert:
        return "Alert"

    return "Normal"