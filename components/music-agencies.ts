export interface KpopAgencyPreset {
  name: string;
  shortLabel: string;
  logoPath?: string;
  logoHeightClass?: string;
  aliases?: string[];
}

export const KPOP_AGENCY_PRESETS: KpopAgencyPreset[] = [
  // Verified official logos in public/agencies/*
  { name: "SM Entertainment", shortLabel: "SM", logoPath: "/agencies/sm.svg", logoHeightClass: "h-5", aliases: ["sm"] },
  { name: "YG Entertainment", shortLabel: "YG", logoPath: "/agencies/yg.svg", logoHeightClass: "h-4", aliases: ["yg"] },
  { name: "JYP Entertainment", shortLabel: "JYP", logoPath: "/agencies/jyp.svg", logoHeightClass: "h-4", aliases: ["jyp"] },
  { name: "HYBE", shortLabel: "HYBE", logoPath: "/agencies/hybe.svg", logoHeightClass: "h-3.5", aliases: ["hybe"] },
  { name: "BIGHIT MUSIC", shortLabel: "BIGHIT", logoPath: "/agencies/bighit.svg", logoHeightClass: "h-4", aliases: ["bighit", "big hit"] },
  { name: "PLEDIS", shortLabel: "PLEDIS", logoPath: "/agencies/pledis.svg", logoHeightClass: "h-4", aliases: ["pledis entertainment"] },
  { name: "KOZ", shortLabel: "KOZ", logoPath: "/agencies/koz.png", logoHeightClass: "h-4", aliases: ["koz entertainment"] },
  { name: "STARSHIP", shortLabel: "STARSHIP", logoPath: "/agencies/starship.svg", logoHeightClass: "h-3.5", aliases: ["starship entertainment"] },
  { name: "CUBE", shortLabel: "CUBE", logoPath: "/agencies/cube.svg", logoHeightClass: "h-4", aliases: ["cube entertainment"] },
  { name: "THEBLACKLABEL", shortLabel: "THEBLACKLABEL", logoPath: "/agencies/theblacklabel.svg", logoHeightClass: "h-3.5", aliases: ["the black label", "tbl"] },
  { name: "P NATION", shortLabel: "P NATION", logoPath: "/agencies/pnation.svg", logoHeightClass: "h-4", aliases: ["pnation"] },
  { name: "FNC", shortLabel: "FNC", logoPath: "/agencies/fnc.png", logoHeightClass: "h-5", aliases: ["fnc entertainment"] },
  { name: "RBW", shortLabel: "RBW", logoPath: "/agencies/rbw.png", logoHeightClass: "h-4", aliases: ["rainbow bridge world"] },
  { name: "WAKEONE", shortLabel: "WAKEONE", logoPath: "/agencies/wakeone.svg", logoHeightClass: "h-5", aliases: ["wake one"] },
  { name: "KQ", shortLabel: "KQ", logoPath: "/agencies/kq.png", logoHeightClass: "h-5", aliases: ["kq entertainment"] },
  { name: "BPM", shortLabel: "BPM", logoPath: "/agencies/bpm.svg", logoHeightClass: "h-4", aliases: ["big planet made", "bpm entertainment"] },
  { name: "FANTAGIO", shortLabel: "FANTAGIO", logoPath: "/agencies/fantagio.svg", logoHeightClass: "h-6" },
  { name: "WOOLLIM", shortLabel: "WOOLLIM", logoPath: "/agencies/woollim.png", logoHeightClass: "h-4", aliases: ["woollim entertainment"] },
  { name: "WM", shortLabel: "WM", logoPath: "/agencies/wm.png", logoHeightClass: "h-4", aliases: ["wm entertainment"] },
  { name: "DSP Media", shortLabel: "DSP", logoPath: "/agencies/dsp.png", logoHeightClass: "h-4", aliases: ["dsp"] },
  { name: "EDAM", shortLabel: "EDAM", logoPath: "/agencies/edam.png", logoHeightClass: "h-4", aliases: ["edam entertainment"] },
  { name: "ADOR", shortLabel: "ADOR", logoPath: "/agencies/ador.svg", logoHeightClass: "h-5" },
  { name: "SOURCE MUSIC", shortLabel: "SOURCE MUSIC", logoPath: "/agencies/sourcemusic.svg", logoHeightClass: "h-3.5" },
  { name: "BELIFT LAB", shortLabel: "BELIFT LAB", logoPath: "/agencies/belift.svg", logoHeightClass: "h-4", aliases: ["belift"] },
  { name: "ODD ATELIER", shortLabel: "ODD ATELIER", logoPath: "/agencies/oddatelier.svg", logoHeightClass: "h-5", aliases: ["oa", "oa entertainment"] },
  { name: "LLOUD", shortLabel: "LLOUD", logoPath: "/agencies/lloud.svg", logoHeightClass: "h-3.5" },
  { name: "BLISSOO", shortLabel: "BLISSOO", logoPath: "/agencies/blissoo.svg", logoHeightClass: "h-3.5" },
  { name: "HIGH UP", shortLabel: "HIGH UP", logoPath: "/agencies/highup.svg", logoHeightClass: "h-5", aliases: ["high up entertainment"] },
  { name: "MODHAUS", shortLabel: "MODHAUS", logoPath: "/agencies/modhaus.svg", logoHeightClass: "h-6" },
  { name: "IST", shortLabel: "IST", logoPath: "/agencies/ist.svg", logoHeightClass: "h-4", aliases: ["ist entertainment"] },
  { name: "MYSTIC STORY", shortLabel: "MYSTIC STORY", logoPath: "/agencies/mysticstory.png", logoHeightClass: "h-6", aliases: ["mystic", "mystic entertainment"] },
  { name: "With US", shortLabel: "With US", logoPath: "/agencies/withus.svg", logoHeightClass: "h-5", aliases: ["withus", "with us entertainment"] },
  { name: "TITAN CONTENT", shortLabel: "TITAN", logoPath: "/agencies/titan.svg", logoHeightClass: "h-3.5", aliases: ["titan"] },
  { name: "A2O", shortLabel: "A2O", logoPath: "/agencies/a2o.svg", logoHeightClass: "h-3.5", aliases: ["a2o entertainment"] },
  { name: "YNB", shortLabel: "YNB", logoPath: "/agencies/ynb.png", logoHeightClass: "h-5", aliases: ["ynb entertainment", "y&b", "y&b entertainment"] },
  { name: "C9", shortLabel: "C9", logoPath: "/agencies/c9.svg", logoHeightClass: "h-6", aliases: ["c9 entertainment"] },
  { name: "K-Tigers E&C", shortLabel: "K-TIGERS", logoPath: "/agencies/ktigers.svg", logoHeightClass: "h-4", aliases: ["k-tigers", "ktigers", "k-tiger"] },
  { name: "Chrome Entertainment", shortLabel: "CHROME", logoPath: "/agencies/chrome.svg", logoHeightClass: "h-5", aliases: ["chrome", "chrome ent"] },
  { name: "ASND", shortLabel: "ASND", logoPath: "/agencies/asnd.svg", logoHeightClass: "h-4" },
  { name: "Sony Music", shortLabel: "SONY MUSIC", logoPath: "/agencies/sonymusic.svg", logoHeightClass: "h-6", aliases: ["sony music entertainment", "sony music korea"] },
  { name: "YH Entertainment", shortLabel: "YH", logoPath: "/agencies/yh.png", logoHeightClass: "h-5", aliases: ["yh", "yuehua", "yuehua entertainment"] },
  { name: "Dreamcatcher Company", shortLabel: "DREAMCATCHER", logoPath: "/agencies/dreamcatcher.svg", logoHeightClass: "h-4", aliases: ["dreamcatcher", "happyface"] },
  { name: "Jellyfish Entertainment", shortLabel: "JELLYFISH", logoPath: "/agencies/jellyfish.svg", logoHeightClass: "h-6", aliases: ["jellyfish"] },
  { name: "CHXXTA Company", shortLabel: "CHXXTA", logoPath: "/agencies/chxxta.png", logoHeightClass: "h-3.5", aliases: ["chxxta"] },
  { name: "S2", shortLabel: "S2", logoPath: "/agencies/s2.png", logoHeightClass: "h-6", aliases: ["s2 entertainment"] },
  { name: "ATTRAKT", shortLabel: "ATTRAKT", logoPath: "/agencies/attrakt.svg", logoHeightClass: "h-6" },
  { name: "SWING Entertainment", shortLabel: "SWING", logoPath: "/agencies/swing.svg", logoHeightClass: "h-5", aliases: ["swing"] },
  { name: "CRB Entertainment", shortLabel: "CRB", logoPath: "/agencies/crb.png", logoHeightClass: "h-5", aliases: ["crb", "chorokbaem"] },
  { name: "Polaris Entertainment", shortLabel: "POLARIS", logoPath: "/agencies/polaris.png", logoHeightClass: "h-5", aliases: ["polaris"] },
  { name: "Shofar Entertainment", shortLabel: "SHOFAR", logoPath: "/agencies/shofar.svg", logoHeightClass: "h-3.5", aliases: ["shofar", "shofar music"] },
  { name: "THE MUZE Entertainment", shortLabel: "THE MUZE", logoPath: "/agencies/themuze.svg", logoHeightClass: "h-6", aliases: ["the muze", "themuze"] },
  { name: "Inyeon Entertainment", shortLabel: "INYEON", logoPath: "/agencies/inyeon.png", logoHeightClass: "h-6", aliases: ["inyeon"] },
  { name: "ABD", shortLabel: "ABD", logoPath: "/agencies/abd.svg", logoHeightClass: "h-5", aliases: ["a bold dream"] },
  { name: "F&F Entertainment", shortLabel: "F&F", logoPath: "/agencies/fnf.svg", logoHeightClass: "h-6", aliases: ["f&f", "fnf"] },
  { name: "3Y Corporation", shortLabel: "3Y CORP", logoPath: "/agencies/3ycorp.png", logoHeightClass: "h-5", aliases: ["3y", "3y corp", "tamago production"] },
  { name: "BlockBerry Creative", shortLabel: "BLOCKBERRY", logoPath: "/agencies/blockberry.svg", logoHeightClass: "h-4", aliases: ["blockberry", "bbc"] },
  { name: "XGALX", shortLabel: "XGALX", logoPath: "/agencies/xgalx.svg", logoHeightClass: "h-3" },
];

function normAgency(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function findKpopAgencyPreset(agency: string | null | undefined): KpopAgencyPreset | null {
  if (!agency) return null;
  const target = normAgency(agency);
  if (!target) return null;
  return (
    KPOP_AGENCY_PRESETS.find((preset) => {
      if (normAgency(preset.name) === target || normAgency(preset.shortLabel) === target) return true;
      return preset.aliases?.some((alias) => normAgency(alias) === target) ?? false;
    }) ?? null
  );
}
