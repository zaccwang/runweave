"""Count default-visible static HTML words, excluding closed disclosures.
This intentionally does not count JavaScript-rendered content, CSS visibility,
or words clipped by viewport. Use the browser test for rendered word counts.
Usage: python tests/ui-phase21-density.py BASELINE_INDEX CURRENT_INDEX
"""
import re,sys
from html.parser import HTMLParser
from pathlib import Path

VOID=set("area base br col embed hr img input link meta param source track wbr".split())
class Node:
    def __init__(self,tag,attrs=()):
        self.tag=tag
        self.attrs=dict(attrs)
        self.children=[]
class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root=Node("document")
        self.stack=[self.root]
    def handle_starttag(self,tag,attrs):
        n=Node(tag,attrs);self.stack[-1].children.append(n)
        if tag not in VOID:self.stack.append(n)
    def handle_startendtag(self,tag,attrs):
        self.stack[-1].children.append(Node(tag,attrs))
    def handle_endtag(self,tag):
        for i in range(len(self.stack)-1,0,-1):
            if self.stack[i].tag==tag:
                del self.stack[i:];return
    def handle_data(self,text):
        self.stack[-1].children.append(text)

def visible_text(n):
    if isinstance(n,str):return n
    if n.tag in {"head","script","style","dialog","template"} or "hidden" in n.attrs or "skip-link" in n.attrs.get("class","").split():return ""
    children=n.children
    if n.tag=="details" and "open" not in n.attrs:
        children=[x for x in children if isinstance(x,Node) and x.tag=="summary"][:1]
    return " ".join(visible_text(c) for c in children)

def count(path):
    parser=Parser();parser.feed(Path(path).read_text(encoding="utf-8"))
    return len(re.findall(r"\b[\w]+(?:[-’'][\w]+)*\b",visible_text(parser.root)))

if __name__=="__main__":
    if len(sys.argv)!=3:sys.exit(__doc__)
    baseline,current=map(count,sys.argv[1:])
    print(f"Default-visible static HTML words: {baseline} -> {current}; reduction {(1-current/baseline)*100:.1f}% (not rendered-DOM metric).")
