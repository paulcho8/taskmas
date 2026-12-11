// Secret mission bank — challenging but very doable.
// Every task is something you get ANOTHER guest to do without
// them realizing it's your mission.
export const TASKS = [
  "Get someone to sing at least one full line of a Christmas carol with you.",
  "Get someone to say \"ho ho ho\" out loud.",
  "Get someone to name three of Santa's reindeer.",
  "Get someone to tell you their favorite Christmas movie — and defend it.",
  "Get someone to clink glasses and make a toast with you.",
  "Get someone to take a selfie with you making their best elf face.",
  "Get someone to show you a photo from their camera roll taken this year.",
  "Get someone to hold your drink for at least 30 seconds.",
  "Get someone to give you a genuine compliment.",
  "Get someone to do a high five AND a fist bump back to back.",
  "Get someone to draw a snowman for you (napkin, phone, anything).",
  "Get someone to guess a number between 1 and 10 — any guess counts.",
  "Get someone to lend you something they're carrying (jacket, ring, phone case…).",
  "Get someone to thumb-war you.",
  "Get someone to show you one dance move.",
  "Get someone to tell you a joke — any joke.",
  "Get someone to whisper a secret (real or fake) in your ear.",
  "Get someone to say the word \"mistletoe\" without you saying it first.",
  "Get someone to spell \"poinsettia\" out loud.",
  "Get someone to tell you what they wanted for Christmas as a kid.",
  "Get someone to play rock-paper-scissors best of three with you.",
  "Get someone to swap seats or spots with you.",
  "Get someone to bring you a snack or refill your drink.",
  "Get someone to do their best impression of a celebrity or family member.",
  "Get someone to hold your phone while you \"fix your shoe.\"",
  "Get someone to pinky-promise you something.",
  "Get someone to say the alphabet backward from Z to at least W.",
  "Get someone to do jazz hands.",
  "Get someone to try to lick their elbow.",
  "Get someone to balance an object on their head for 5 seconds.",
  "Get someone to tell you two truths and a lie, and you guess the lie.",
  "Get someone to give you a round of applause.",
  "Get someone to say \"Bah humbug!\"",
  "Get someone to check tomorrow's weather for you on their phone.",
  "Get someone to take a (non-selfie) photo of you posing by the tree.",
  "Get someone to teach you anything in under 30 seconds.",
  "Get someone to hum a song until you guess what it is.",
  "Get someone to speak in an accent for one full sentence.",
  "Get someone to let you borrow their phone flashlight.",
  "Get someone to stretch or touch their toes with you.",
  "Get someone to agree out loud that you are \"so right.\"",
  "Get someone to wave at the TV screen.",
  "Get someone to tell you their New Year's resolution.",
  "Get someone to fist-bump-explode with full sound effects.",
];

export function randomTask(exclude = []) {
  const pool = TASKS.filter((t) => !exclude.includes(t));
  const list = pool.length ? pool : TASKS;
  return list[Math.floor(Math.random() * list.length)];
}
