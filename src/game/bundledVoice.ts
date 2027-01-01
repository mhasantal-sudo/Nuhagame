/**
 * Auto-generated map of bundled real Bengali kid-voice commentary MP3 files
 * packaged inside /public/voice/ so audio plays 100% loudly & offline inside the APK
 * even with zero internet, zero login, and zero OS Bengali TTS voice pack!
 */
export const BUNDLED_VOICE_FILES: Readonly<Record<string, string>> = {
  "চলো জুহা, দৌড়াও! আম্মু পিছে আসছে! নানাবাড়ি যেতে হবে!": "start_0.mp3",
  "ওরে বাবা! নোহা আর জুহা দুই বোন ছুটছে নানাবাড়ির দিকে!": "start_1.mp3",
  "হুররে! লাফ দাও নোহা, গর্তটা পার হও!": "jump_1.mp3",
  "ইয়াহু! সুপার পাওয়ার পেয়ে গেছে নোহা আর জুহা!": "powerup_0.mp3",
  "মজা! এখন আর আম্মু ধরতে পারবে না!": "powerup_1.mp3",
  "বাহ! হোভারবোর্ড নোহা আর জুহাকে রক্ষা করেছে!": "board_save_0.mp3",
  "দারুণ! বোর্ড বাঁচিয়ে দিলো, আরও সামনে দৌড়াও!": "board_save_1.mp3",
  "উফ! সাবধান নোহা! আম্মু কিন্তু দৌড়ে আসছে!": "hit_2_0.mp3",
  "হাল ছেড়ো না জুহা! তাড়াতাড়ি সামনে দৌড়াও!": "hit_2_1.mp3",
  "ওরে! আম্মু একদম কাছে এসে গেছে! জোরে দৌড়াও নোহা!": "hit_1_0.mp3",
  "পালাও পালাও! আম্মু ধরে ফেলবে এবার!": "hit_1_1.mp3",
  "হায় হায়! আম্মু নোহা আর জুহাকে ধরে ফেলেছে! আবার খেলো!": "gameover_0.mp3",
  "আম্মু বলছে, ধরে ফেলেছি দুই দুষ্টুকে! চলো আবার দৌড়াই!": "gameover_1.mp3",
  "পিচ ঢালা পাকা রাস্তা! সামনে বাস ও গাড়ি আসছে, সাবধান!": "ground_highway_0.mp3",
  "বরিশালের পাকা সড়কে ছুটছে নোহা আর জুহা!": "ground_highway_1.mp3",
  "ওয়াও! নদী এসে গেছে! কাঠের নৌকায় চড়ে পার হও নোহা আর জুহা!": "ground_river_0.mp3",
  "ওই দেখো নৌকা! লাফ দিয়ে নৌকায় ওঠো দুই বোন!": "ground_river_1.mp3",
  "নানাবাড়ি বেতাগী, ঝোপখালী, মোল্লাবাড়ি— ছুটছে দুই বোন!": "idle_1.mp3",
  "পাশে সাইনবোর্ড দেখো নোহা! আমরা নানাবাড়ির পথে!": "idle_3.mp3",
  "এখন আমরা পৌঁছে গেলাম বাকেরগঞ্জ-এ! ছুটছে দুই বোন নানাবাড়ির দিকে!": "place_1.mp3",
  "এখন আমরা পৌঁছে গেলাম নেয়ামতি-এ! ছুটছে দুই বোন নানাবাড়ির দিকে!": "place_2.mp3",
  "এখন আমরা পৌঁছে গেলাম বিবিচিনি-এ! ছুটছে দুই বোন নানাবাড়ির দিকে!": "place_3.mp3",
  "হুররে! ঝোপখালী! নানাবাড়ি একদম কাছেই!": "place_4.mp3"
};

export const BUNDLED_VOICE_FALLBACK_BY_EVENT: Readonly<Record<string, string>> = {
  start: "start_0.mp3",
  jump: "jump_1.mp3",
  double_jump: "jump_1.mp3",
  slide: "board_save_1.mp3",
  coin_streak: "powerup_0.mp3",
  powerup: "powerup_0.mp3",
  board_save: "board_save_0.mp3",
  hit_2: "hit_2_0.mp3",
  hit_1: "hit_1_0.mp3",
  gameover: "gameover_0.mp3",
  ground_highway: "ground_highway_0.mp3",
  ground_broken: "hit_2_0.mp3",
  ground_tunnel: "powerup_0.mp3",
  ground_slipper: "board_save_1.mp3",
  ground_skyway: "jump_1.mp3",
  ground_dirt: "ground_highway_1.mp3",
  ground_river: "ground_river_0.mp3",
  pit_fall: "hit_1_0.mp3",
  place: "place_4.mp3",
  idle: "idle_1.mp3",
};

export function getBundledVoiceFile(text: string): string | null {
  return BUNDLED_VOICE_FILES[text] ?? null;
}

export function getBundledVoiceFileForEvent(event: string): string | null {
  return BUNDLED_VOICE_FALLBACK_BY_EVENT[event] ?? null;
}
