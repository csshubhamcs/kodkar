import { orderedKeywords, type SidebarEntry } from "./kodkar-keywords";

export const KEYWORD_ENTRIES: SidebarEntry[] = orderedKeywords.map((k) => ({
  keyword: k.keyword,
  tutorialId: k.tutorialId,
  icon: k.icon,
}));

export const KEYWORD_TO_TUTORIAL_ID: Record<string, string> = Object.fromEntries(
  KEYWORD_ENTRIES.map((e) => [e.keyword, e.tutorialId]),
);

export interface Tutorial {
  id: string;
  keyword: string;
  title: string;
  hinglish: string;
  english: string;
  description: string;
  syntax: string;
  code: string;
  output?: string[];
  icon: string;
}

export const tutorials: Tutorial[] = [
  {
    id: "boldo",
    keyword: "boldo",
    title: "Print Output",
    hinglish: "bol do — screen par dikha do",
    english: "say it — prints value to the screen",
    description:
      "boldo se aap koi bhi value console par print kar sakte ho — strings, numbers, expressions sab kuch.",
    syntax: "boldo(<value>)",
    code: `boldo("Namaste Duniya!")
boldo(42)
boldo("Jodo: " + (3 + 4))`,
    output: ["Namaste Duniya!", "42", "Jodo: 7"],
    icon: "chat",
  },
  {
    id: "pucho",
    keyword: "pucho",
    title: "Take Input",
    hinglish: "pucho — user se sawaal pucho",
    english: "ask — takes input from the user",
    description:
      "pucho se aap user se input le sakte ho. Yeh ek prompt dikhata hai aur user ka jawaab **string** ke form mein return karta hai. Arithmetic karni ho to num() use karo.",
    syntax: 'pucho("prompt message")',
    code: `manlo naam = pucho("Aapka naam kya hai?")
boldo("Namaste " + naam)`,
    output: ["Aapka naam kya hai?", "Namaste Dost"],
    icon: "help",
  },
  {
    id: "num",
    keyword: "num",
    title: "Parse Number",
    hinglish: "num — string ko number banao",
    english: "parse number — converts a string value to a number",
    description:
      "pucho() humesha string return karta hai. Agar us input par arithmetic karni ho, num() use karo. Number par num() lagana safe hai (idempotent). Invalid string ko 0 bana deta hai.",
    syntax: "num(<value>)",
    code: `manlo a = num(pucho("Pehla number? "))
manlo b = num(pucho("Doosra number? "))
boldo(a + b)`,
    output: ["Pehla number? 7", "Doosra number? 3", "10"],
    icon: "numbers",
  },
  {
    id: "manlo",
    keyword: "manlo",
    title: "Variable Declaration",
    hinglish: "maan lo — maan lo yeh value hai (sirf pehli baar)",
    english: "let's assume — declares a new variable. Reassignment later is bare `name = value` (no manlo).",
    description:
      "manlo se aap naye variables bana sakte ho — numbers, strings, booleans sab kuch. Ek baar variable ban jaaye, to uski value badalne ke liye `manlo` dobara mat likho; seedha `naam = naya_value` likho.",
    syntax: "manlo <naam> = <value>     // pehli baar\n<naam> = <value>           // baad mein reassign",
    code: `manlo x = 10
manlo sahi = sach

boldo(x)
x = x + 5        // reassign — bina manlo ke
boldo(x)
boldo(sahi)`,
    output: ["10", "15", "sach"],
    icon: "key",
  },
  {
    id: "literals",
    keyword: "sach / jhoot / khali",
    title: "Literals & Values",
    hinglish: "sach = true, jhoot = false, khali = null",
    english: "true / false / null — boolean and null literals",
    description:
      "Kodkar mein boolean values ke liye sach (true) aur jhoot (false) use hota hai. khali ka matlab hai null / empty.",
    syntax: "manlo flag = sach\nmanlo empty = khali",
    code: `manlo ready = sach
manlo done = jhoot
manlo data = khali

boldo(ready)
boldo(done)
boldo(data)`,
    output: ["sach", "jhoot", "khali"],
    icon: "toggle_on",
  },
  {
    id: "yadi",
    keyword: "yadi / nahito / anyatha",
    title: "Conditionals",
    hinglish: "yadi = agar, nahito = nahi to, anyatha = warna",
    english: "if / else if / else — conditional branching",
    description:
      "yadi se condition check karo. Agar pehli condition sach nahi hai to nahito se aur check karo. anyatha tab chalega jab koi bhi condition sach nahi.",
    syntax: "yadi (condition) { ... } nahito (condition) { ... } anyatha { ... }",
    code: `manlo marks = 75

yadi (marks > 90) {
  boldo("Outstanding!")
} nahito (marks > 60) {
  boldo("Accha hai!")
} anyatha {
  boldo("Aur mehnat karo")
}`,
    output: ["Accha hai!"],
    icon: "call_split",
  },
  {
    id: "jabtak",
    keyword: "jabtak",
    title: "While Loop",
    hinglish: "jab tak — jab tak condition sach hai, repeat karo",
    english: "while — loops as long as the condition is true",
    description:
      "jabtak loop tab tak chalta rahega jab tak condition sach hai. Dhyaan rakhna — infinite loop se bachna!",
    syntax: "jabtak (condition) { ... }",
    code: `manlo i = 1
jabtak (i <= 5) {
  boldo(i)
  i = i + 1
}`,
    output: ["1", "2", "3", "4", "5"],
    icon: "loop",
  },
  {
    id: "chalao",
    keyword: "chalao / se / jabtak / badha",
    title: "For Loop",
    hinglish: "chalao = loop chalao, se = se lekar, jabtak = jab tak condition sach ho, badha = kitna badhao",
    english: "run a loop — either over an inclusive range (se) or while a condition holds (jabtak); optional badha step",
    description:
      "chalao loop do tarikon se chalta hai. Range form: `chalao i = 1 se 10` ek inclusive range par count karta hai. Conditional form: `chalao i = 1 jabtak i <= n` jab tak condition sach hai tab tak chalta hai — jisse dynamic bound ya complex condition likh sakte ho. Dono forms mein `badha <step>` optional hai (default 1).",
    syntax:
      "chalao i = 1 se 10 { ... }\nchalao i = 0 se 100 badha 5 { ... }\nchalao i = 1 jabtak i <= n { ... }\nchalao i = 0 jabtak i < limit() badha 2 { ... }",
    code: `chalao i = 1 se 5 {
  boldo(i)
}

boldo("---")

manlo n = 3
chalao i = 1 jabtak i <= n {
  boldo(i)
}`,
    output: ["1", "2", "3", "4", "5", "---", "1", "2", "3"],
    icon: "replay",
  },
  {
    id: "kaam",
    keyword: "kaam / wapas",
    title: "Functions",
    hinglish: "kaam = function banao, wapas = value return karo",
    english: "task / return — define reusable functions",
    description:
      "kaam se naye functions banao. Parameters pass kar sakte ho. wapas se value return hoti hai calling code ko.",
    syntax: "kaam <naam>(<params>) { ... wapas value }",
    code: `kaam jodo(a, b) {
  wapas a + b
}

kaam namaste(naam) {
  boldo("Namaste " + naam)
}

boldo(jodo(3, 4))
namaste("Duniya")`,
    output: ["7", "Namaste Duniya"],
    icon: "functions",
  },
];
