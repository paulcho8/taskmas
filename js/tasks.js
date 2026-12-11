// Secret mission bank — tuned so every task could plausibly come up in
// normal Friendsmas conversation. Nothing that screams "this is my mission."
export const TASKS = [
  // conversation
  "Get someone to tell you their favorite Christmas movie.",
  "Get someone to tell you what they wanted for Christmas as a kid.",
  "Get someone to tell you their New Year's resolution.",
  "Get someone to tell you what they're most looking forward to next year.",
  "Get someone to tell you their winter travel or holiday plans.",
  "Get someone to tell you an embarrassing holiday story.",
  "Get someone to tell you how they met the host.",
  "Get someone to tell you their favorite dish at the party tonight.",
  "Get someone to recommend a show or movie to watch over the break.",
  "Get someone to give you a restaurant recommendation.",
  "Get someone to tell you their go-to karaoke song.",
  "Get someone to tell you their Spotify Wrapped top artist.",
  "Get someone to tell you their most-used emoji.",
  "Get someone to guess your zodiac sign.",
  "Get someone to tell you a joke.",
  "Get someone to agree with a fake hot take you fully commit to.",
  // phones & photos
  "Get someone to show you a photo of their pet (or their lock screen).",
  "Get someone to show you a photo they took this past year.",
  "Get someone to show you their phone wallpaper.",
  "Get someone to show you a meme.",
  "Get someone to text you something while you're both at the party.",
  "Get someone to teach you something on your phone.",
  "Get someone to check tomorrow's weather for you.",
  "Get someone to take a (non-selfie) photo of you.",
  "Get someone to take a selfie with you.",
  // little favors & moves
  "Get someone to bring you a drink or a snack.",
  "Get someone to hold your drink for a moment.",
  "Get someone to hold your phone for a moment.",
  "Get someone to lend you something they're wearing or carrying.",
  "Get someone to swap seats or spots with you.",
  "Get someone to walk across the room with you.",
  "Get someone to make real plans with you for January.",
  "Get someone to pinky-promise you something.",
  // social beats
  "Get someone to give you a compliment.",
  "Get someone to compliment your outfit (no fishing).",
  "Get someone to cheers or toast with you twice tonight.",
  "Get someone to high-five you.",
  "Get someone to fist-bump you.",
  "Get someone to laugh at a joke you made up on the spot.",
  "Get someone to yawn right after you yawn.",
  "Get someone to say \"Merry Christmas\" to you before you say it to them.",
  // word baits (you can't say the word first)
  "Get someone to say \"Mariah Carey\" without saying it yourself.",
  "Get someone to say \"eggnog\" without saying it yourself.",
  "Get someone to say \"White Elephant\" without saying it yourself.",
];

export function randomTask(exclude = []) {
  const pool = TASKS.filter((t) => !exclude.includes(t));
  const list = pool.length ? pool : TASKS;
  return list[Math.floor(Math.random() * list.length)];
}
