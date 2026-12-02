#!/usr/bin/env python3
"""usage: fill_prompt.py NAME "WHO" "OUTFIT"  -> prints the ready prompt (comment header stripped)"""
import sys, re, os
t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prompt_template.md')).read()
t = re.sub(r'<!--.*?-->\n', '', t, flags=re.S)
n, who, outfit = sys.argv[1:4]
print(t.replace('{NAME}', n).replace('{WHO}', who).replace('{OUTFIT}', outfit).strip())
