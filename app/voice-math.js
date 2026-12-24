// Recognize two small integers and one operation. Rebuild the expression
// from numbers and a fixed operator. Never execute or type the transcript.
const numbers = new Map();
for (const [n, names] of [
  "zero poojyam",
  "one onnu oru",
  "two rendu",
  "three moonu",
  "four naalu",
  "five anju",
  "six aaru",
  "seven ezhu",
  "eight ettu",
  "nine onbadhu",
  "ten pathu",
  "eleven padhinonnu",
  "twelve pannendu",
  "thirteen padhimoonu",
  "fourteen padhinaalu",
  "fifteen padhinanju",
  "sixteen padhinaaru",
  "seventeen padhinezhu",
  "eighteen padhinettu",
  "nineteen pathonbadhu",
].entries())
  for (const word of names.split(" ")) numbers.set(word, n);
for (const [i, names] of [
  "twenty iruvadhu",
  "thirty muppadhu",
  "forty naarpadhu",
  "fifty aimbadhu",
  "sixty aruvadhu",
  "seventy ezhuvadhu",
  "eighty enbadhu",
  "ninety thonnooru",
].entries())
  for (const word of names.split(" ")) numbers.set(word, 20 + i * 10);

function small(text) {
  if (/^(?:0|[1-9]\d?)$/.test(text)) return Number(text);
  if (numbers.has(text)) return numbers.get(text);
  const parts = text.split(/[ -]/);
  if (parts.length !== 2) return;
  const a = numbers.get(parts[0]),
    b = numbers.get(parts[1]);
  if (a >= 20 && b >= 1 && b <= 9) return a + b;
}
function operand(text) {
  const unsigned = text.replace(/^(?:-|minus |negative )/u, "");
  let n = small(unsigned);
  if (/^[1-9]\d{2}$/.test(unsigned)) n = Number(unsigned);
  const h = /^(\S+) (?:hundred|nooru)(?: (?:and )?(.+))?$/u.exec(unsigned);
  if (h) {
    const hundreds = small(h[1]),
      tail = h[2] ? small(h[2]) : 0;
    if (hundreds >= 1 && hundreds <= 9 && tail != null)
      n = hundreds * 100 + tail;
  }
  if (n != null) return unsigned === text ? n : -n;
}
function answer(left, op, right, show) {
  const a = operand(left),
    b = operand(right);
  if (a == null || b == null) return;
  if (op === "/" && b === 0)
    return {
      kind: "clarify",
      message: "Can't divide by zero. Which other number should I use?",
    };
  const value =
    op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;
  const expression = String(a) + op + (b < 0 ? "(" + b + ")" : String(b));
  return {
    kind: "calculation",
    expression,
    result: String(value),
    show: show && a >= 0 && b >= 0,
  };
}
const operations = [
  [/^multiply /, /^(?:by|with)$/, "*"],
  [/^divide /, /^by$/, "/"],
  [/^subtract /, /^from$/, "-", true],
  [/^(?:add|sum of) /, /^(?:and|to)$/, "+"],
  [/(?: ah)? (?:add pannu|koottu)$/u, /^(?:and|ooda|kooda)$/u, "+"],
  [/(?: ah)? (?:subtract pannu|kazhi)$/u, /^(?:la irundhu|from)$/u, "-"],
  [/ multiply pannu$/u, /^(?:ooda|by)$/u, "*"],
  [/ divide pannu$/u, /^(?:aala|by)$/u, "/"],
];
function calculation(text) {
  if (!text || text.length > 150) return;
  let body = text.replace(/^(?:can you |could you |please )/, "");
  const named = body
    .replace(
      /^(?:(?:open|launch|start) (?:the )?calculator(?:,? (?:and then|and|then|to)|,)|calculator (?:la|open pannu (?:apparam|and)|open panni)) /u,
      "",
    )
    .replace(/ (?:on|in) (?:the )?calculator$/, "");
  const show = body !== named;
  body = show ? named.replace(/^search (?:for )?/, "") : body;
  const expression = body
    .replace(/^(?:calculate |compute |what is |what's |how much is |work out )/, "")
    .replace(/ evvalavu$/u, "");
  if (show || expression !== body) {
    const numeric = /^(-?\d{1,3})\s*([+\-*/×÷x])\s*(-?\d{1,3})$/.exec(
      expression,
    );
    if (numeric)
      return answer(
        numeric[1],
        { "×": "*", x: "*", "÷": "/" }[numeric[2]] || numeric[2],
        numeric[3],
        show,
      );
  }
  const rule = operations.find(([verb]) => verb.test(expression));
  const terms = (
    rule
      ? expression.replace(rule[0], "")
      : expression
          .replace(/ multiplied by /, " times ")
          .replace(/ divided by /, " divide ")
  ).split(" ");
  if (terms.length < 3 || terms.length > 14) return;
  const words = {
    plus: "+",
    minus: "-",
    times: "*",
    into: "*",
    divide: "/",
  };
  for (let i = 1; i < terms.length - 1; i++) {
    const word = terms[i];
    const op = rule
      ? rule[1].test(word) && rule[2]
      : Object.hasOwn(words, word) && words[word];
    if (!op) continue;
    let a = terms.slice(0, i).join(" "),
      b = terms.slice(i + 1).join(" ");
    if (rule?.[3]) [a, b] = [b, a];
    const value = answer(a, op, b, show);
    if (value) return value;
  }
}
module.exports = { calculation };
