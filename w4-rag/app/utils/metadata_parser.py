# app/utils/metadata_parser.py

import re


def extract_yaml_header(text: str):
    """
    Extract YAML front matter between --- ... ---
    """
    match = re.search(r"---(.*?)---", text, re.DOTALL)
    if not match:
        return {}

    yaml_block = match.group(1)

    metadata = {}

    for line in yaml_block.split("\n"):
        if ":" in line:
            key, value = line.split(":", 1)
            metadata[key.strip()] = value.strip()

    return metadata