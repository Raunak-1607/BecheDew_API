// Common Bangla shopping words, so simple Bangla searches work too.
const BANGLA_WORDS: [string, string][] = [
  ["মোটরসাইকেল", "motorcycle"],
  ["ল্যাপটপ", "laptop"],
  ["মোবাইল", "phone"],
  ["আইফোন", "iphone"],
  ["ফোন", "phone"],
  ["বাইক", "bike"],
  ["ফ্রিজ", "fridge"],
  ["টেবিল", "table"],
  ["চেয়ার", "chair"],
  ["ঘড়ি", "watch"],
  ["চট্টগ্রাম", "chattogram"],
  ["ঢাকা", "dhaka"],
  ["সিলেট", "sylhet"],
  ["হাজার", "k"],
  ["লাখ", "lakh"],
  ["টাকা", "taka"],
  ["মধ্যে", "moddhe"],
  ["রিফান্ড", "refund"],
  ["পেমেন্ট", "payment"],
  ["ডেলিভারি", "delivery"],
  ["বিক্রি", "sell"],
];

// Lowercase words with single spaces around them: "30,000 BDT" -> " 30000 bdt ".
export const normalize = (value: string) => {
  let text = value.normalize("NFC").toLowerCase();
  for (const [bangla, english] of BANGLA_WORDS) {
    text = text.replaceAll(bangla.normalize("NFC"), ` ${english} `);
  }
  text = text
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[^a-z0-9.\s]/g, " ")
    .replace(/\.(?!\d)/g, " ");
  return ` ${text.replace(/\s+/g, " ").trim()} `;
};
