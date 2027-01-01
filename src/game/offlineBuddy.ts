import type { BuddyGameContext, BuddyMood } from './talkingBuddy';

export interface PlayfulReply {
  reply: string;
  mood: BuddyMood;
}

function cleanHeardText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/**
 * Generates an instant, loving, playful Bengali Talking Tom–style reply
 * for anything a 4-year-old says — zero internet, login, or server needed.
 */
export function buildPlayfulBengaliReply(
  rawHeard: string,
  ctx: BuddyGameContext
): PlayfulReply {
  const heard = cleanHeardText(rawHeard);
  const low = heard.toLowerCase();

  if (!heard) {
    return {
      reply: `হাহাহা! আবার বলো বাবু! নোহা আর জুহা শুনছে!`,
      mood: 'happy',
    };
  }

  // Greetings
  if (/হ্যালো|হাই|সালাম|আসসালামু|নমস্কার|কেমন আছো|hello|hi|salam/i.test(low)) {
    return {
      reply: `ওয়ালাইকুম সালাম বাবু! আমি ভালো আছি, চলো ${ctx.placeName} হয়ে নানাবাড়ি দৌড়াই!`,
      mood: 'happy',
    };
  }

  // Family & loved ones
  if (/আম্মু|মা\b|মাম্মা|ammu|mom/i.test(low)) {
    return {
      reply: `ওরে বাপরে! আম্মু পিছে দৌড়ে আসছে! তাড়াতাড়ি লাফ দাও নোহা!`,
      mood: 'excited',
    };
  }
  if (/আব্বু|বাবা|পাপা|abbu|baba|dad/i.test(low)) {
    return {
      reply: `হাহাহা! আব্বু দেখছে নোহা আর জুহা কত জোরে দৌড়াচ্ছে!`,
      mood: 'happy',
    };
  }
  if (/নানা|নানু|দাদা|দাদু|নানাবাড়ি|নানাবাড়ি|nana|nanu|dada/i.test(low)) {
    return {
      reply: `ইয়াহু! নানাবাড়ি ${ctx.isNanaBari ? 'এসে গেছি' : 'একদম কাছেই'}! মজা করবো!`,
      mood: 'excited',
    };
  }
  if (/জুহা|নোহা|আপু|বোন|noha|juha/i.test(low)) {
    return {
      reply: `হাহাহা! নোহা আর জুহা দুই বোন একসাথে সেরা! শাবাশ!`,
      mood: 'laugh',
    };
  }

  // Play, run, jump, coins, game talk
  if (/লাফ|জাম্প|দৌড়|দৌড়|খেল|কয়েন|কয়েন|নৌকা|বাস|গাড়ি|jump|run|coin/i.test(low)) {
    return {
      reply: `সাব্বাস! এখন ${ctx.coins} কয়েন হয়েছে! আরও জোরে লাফ দাও!`,
      mood: 'excited',
    };
  }

  // Food & treats
  if (/খাব|ভাত|আম|চকলেট|আইসক্রিম|দুধ|পানি|মিষ্টি|বিস্কুট|কেক|মজা/i.test(low)) {
    return {
      reply: `ইয়াম্মি! আমারও খুব খেতে ইচ্ছা করছে! নানাবাড়ি গিয়ে মজা করে খাবো!`,
      mood: 'silly',
    };
  }

  // Songs, rhymes, stories, jokes
  if (/গান|ছড়া|ছড়া|গল্প|হাস|মজার|কৌতুক|নাচ|song|dance/i.test(low)) {
    return {
      reply: `হাহাহা! টিকটিক টিকটিক ঘড়ি চলে, নোহা জুহা দৌড়ে চলে! দারুণ!`,
      mood: 'laugh',
    };
  }

  // Animals
  if (/বিড়াল|বিড়াল|কুকুর|পাখি|মাছ|হাতি|বাঘ|গরু|হাঁস|মুরগি/i.test(low)) {
    return {
      reply: `হিহিহি! মিঁউ মিঁউ! চলো আমরা সবাই মিলে মজা করে খেলি!`,
      mood: 'silly',
    };
  }

  // Love & sweet words
  if (/ভালোবাসি|ভালো|সুন্দর|কিউট|আদর|ধন্যবাদ|thanks|love/i.test(low)) {
    return {
      reply: `উম্মাহ! আমিও তোমাকে অনেক ভালোবাসি লক্ষ্মী বাবু!`,
      mood: 'happy',
    };
  }

  // Default Talking Tom playful echo of ANY sentence the child actually spoke!
  const trimmedEcho = heard.length > 36 ? `${heard.slice(0, 36)}…` : heard;
  const templates: PlayfulReply[] = [
    {
      reply: `হাহাহা! ${trimmedEcho}! কী মজার কথা বললে বাবু!`,
      mood: 'laugh',
    },
    {
      reply: `হিহি! ${trimmedEcho}! আমিও বলছি ${trimmedEcho}!`,
      mood: 'silly',
    },
    {
      reply: `বাহ বাবু! ${trimmedEcho}! চলো জুহাকে নিয়ে আরও সামনে দৌড়াই!`,
      mood: 'excited',
    },
  ];
  // Deterministic variety based on text length so repeated tests & speech feel lively
  return templates[heard.length % templates.length];
}
