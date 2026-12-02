# -*- coding: utf-8 -*-
"""兼容入口：中医信息学的 hand-parts 合并，等价于 merge_hand_parts.py --std zhongyi-xinxi-xue"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.exit(subprocess.call([sys.executable, os.path.join(HERE, 'merge_hand_parts.py'),
                          '--std', 'zhongyi-xinxi-xue'] + sys.argv[1:]))
