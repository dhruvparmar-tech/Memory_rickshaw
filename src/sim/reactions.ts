/**
 * What passengers say about your driving. Every line belongs to something that really happened, nobody talks without a
 * pause, and a line comes back only after all the others of its kind have been used.
 */
import { Rng } from "./rng";

export type Cause = "calm" | "fast" | "drift" | "jump" | "stunt" | "crash" | "danger" | "near" | "rain" | "night" | "cow" | "police" | "late" | "nitro";
/** [Hinglish, Hindi] */
type Line = readonly [string, string];
export const LINES: Record<Cause, readonly Line[]> = {
  calm: [
    ["Bhaiya, aap toh bade aaram se chalate ho!", "भैया, आप तो बड़े आराम से चलाते हो!"], ["Wah, aisi ride ho toh AC ki kya zaroorat!", "वाह, ऐसी राइड हो तो एसी की क्या ज़रूरत!"],
    ["Hawa achhi lag rahi hai aaj.", "हवा अच्छी लग रही है आज।"], ["Bhaiya, aapka naam kya hai? Number save kar loon?", "भैया, आपका नाम क्या है? नंबर सेव कर लूँ?"], ["Kitni shaanti hai. Bas chai ki kami hai.", "कितनी शांति है। बस चाय की कमी है।"],
  ],
  fast: [
    ["Bhaiya, meter se zyada toh speed badh rahi hai!", "भैया, मीटर से ज़्यादा तो स्पीड बढ़ रही है!"], ["Aaram se, bhaiya! Mujhe pahunchna hai, udna nahi!", "आराम से, भैया! मुझे पहुँचना है, उड़ना नहीं!"],
    ["Meri topi ud gayi!", "मेरी टोपी उड़ गई!"], ["Auto hai ya bullet train?", "ऑटो है या बुलेट ट्रेन?"], ["Bhaiya, petrol free mil raha hai kya?", "भैया, पेट्रोल फ्री मिल रहा है क्या?"],
  ],
  drift: [
    ["Bhaiya, ride chahiye thi, roller coaster nahi!", "भैया, राइड चाहिए थी, रोलर कोस्टर नहीं!"], ["Auto side se chal raha hai! SIDE SE!", "ऑटो साइड से चल रहा है! साइड से!"],
    ["Waah! Ek baar aur!", "वाह! एक बार और!"], ["Mera samosa doosri taraf chala gaya!", "मेरा समोसा दूसरी तरफ़ चला गया!"], ["Yeh kaunsi driving school hai, bhaiya?", "यह कौन सा ड्राइविंग स्कूल है, भैया?"],
  ],
  jump: [
    ["AREY BHAI! YE AUTO HAI YA ROCKET?", "अरे भाई! ये ऑटो है या रॉकेट?"], ["Hum hawa mein hain! HAWA MEIN!", "हम हवा में हैं! हवा में!"], ["Dharti maa, bas ek baar aur mil jao!", "धरती माँ, बस एक बार और मिल जाओ!"],
    ["Iska extra charge lagega kya?", "इसका एक्स्ट्रा चार्ज लगेगा क्या?"],
  ],
  stunt: [["Wah bhaiya! Kya driving hai!", "वाह भैया! क्या ड्राइविंग है!"], ["Film mein kaam karte ho kya?", "फ़िल्म में काम करते हो क्या?"], ["Yeh toh maine video bana liya!", "यह तो मैंने वीडियो बना लिया!"], ["Hero ho, bhaiya! Hero!", "हीरो हो, भैया! हीरो!"]],
  crash: [
    ["Mujhe ghar jaana tha, hospital nahi!", "मुझे घर जाना था, हॉस्पिटल नहीं!"], ["Arre! Deewar dikhi nahi kya?", "अरे! दीवार दिखी नहीं क्या?"], ["Meri chai gir gayi, bhaiya!", "मेरी चाय गिर गई, भैया!"],
    ["Brake bhi hota hai auto mein!", "ब्रेक भी होता है ऑटो में!"], ["Bumper gaya. Ab kya bachega?", "बंपर गया। अब क्या बचेगा?"],
  ],
  danger: [
    ["Bhaiya, aaram se chalao!", "भैया, आराम से चलाओ!"], ["Main yahin utar jaata hoon... chalte auto se bhi!", "मैं यहीं उतर जाता हूँ... चलते ऑटो से भी!"], ["Hanuman ji, bacha lo!", "हनुमान जी, बचा लो!"], ["Insurance hai na, bhaiya?", "इंश्योरेंस है ना, भैया?"],
  ],
  near: [["Uff! Ek inch ka farak tha!", "उफ़! एक इंच का फ़र्क था!"], ["Uske sheeshe mein maine apna chehra dekha!", "उसके शीशे में मैंने अपना चेहरा देखा!"], ["Bach gaye! Bach gaye!", "बच गए! बच गए!"]],
  rain: [["Baarish! Pakode kha ke chalein?", "बारिश! पकौड़े खा के चलें?"], ["Sadak geeli hai, bhaiya, dheere.", "सड़क गीली है, भैया, धीरे।"], ["Parda laga do, main bheeg raha hoon!", "पर्दा लगा दो, मैं भीग रहा हूँ!"]],
  night: [["Raat ka sheher kitna sundar hai.", "रात का शहर कितना सुंदर है।"], ["Headlight jal rahi hai na, bhaiya?", "हेडलाइट जल रही है ना, भैया?"]],
  cow: [["Gau mata ko side do, bhaiya!", "गौ माता को साइड दो, भैया!"], ["Traffic police ho ya gaay, rukna padega.", "ट्रैफ़िक पुलिस हो या गाय, रुकना पड़ेगा।"]],
  police: [["Peeche police hai! Maine kuch nahi kiya!", "पीछे पुलिस है! मैंने कुछ नहीं किया!"], ["Bhaiya, sach batao, kya kiya tumne?", "भैया, सच बताओ, क्या किया तुमने?"]],
  late: [["Bhaiya, thoda jaldi! Meri ghadi daud rahi hai.", "भैया, थोड़ा जल्दी! मेरी घड़ी दौड़ रही है।"], ["Itni der mein toh paidal pahunch jaata.", "इतनी देर में तो पैदल पहुँच जाता।"]],
  nitro: [["Yeh neeli aag kahan se aa rahi hai?!", "यह नीली आग कहाँ से आ रही है?!"], ["NITRO? AUTO MEIN?!", "नाइट्रो? ऑटो में?!"]],
};
/** What each thing does to the passenger's mood, from 0 to 100. Brave passengers enjoy what others fear. */
const FEEL: Record<Cause, readonly [shy: number, brave: number]> = {
  calm: [3, 0], fast: [-3, 3], drift: [-5, 4], jump: [-7, 7], stunt: [-2, 8], crash: [-14, -9], danger: [-8, -4], near: [-6, 3], rain: [0, 0], night: [0, 0], cow: [0, 0], police: [-6, 2], late: [-4, -5], nitro: [-3, 5],
};
const PAUSE = 8, AGAIN = 16;

export class Passenger {
  mood = 75;
  /** Seconds until anybody may talk again. */
  private quiet = 6;
  private readonly used = new Map<Cause, number>();
  private readonly bags = new Map<Cause, number[]>();
  private readonly last = new Map<Cause, number>();
  private clock = 0;
  private smooth = 0;
  private bumps: number[] = [];
  constructor(readonly brave: boolean, private readonly rng = new Rng(Date.now())) {}

  /** Something happened. Gives a line, or null if it is not the time to talk. The mood changes in any case. */
  on(cause: Cause, hindi = false): string | null {
    this.mood = Math.max(0, Math.min(100, this.mood + FEEL[cause][this.brave ? 1 : 0]));
    if (cause === "crash") {
      this.smooth = 0;
      this.bumps = [...this.bumps.filter((t) => t > this.clock - 14), this.clock];
      // The third bump in a short time is not bad luck any more.
      if (this.bumps.length >= 3) {
        this.bumps = [];
        cause = "danger";
      }
    }
    // A crash may interrupt a silence, but not another sentence.
    if (this.quiet > (cause === "crash" || cause === "danger" ? PAUSE - 3 : 0) || (this.used.get(cause) ?? -99) > this.clock - AGAIN) return null;
    this.quiet = PAUSE;
    this.used.set(cause, this.clock);
    let bag = this.bags.get(cause);
    // Start the list again, but never with the line that was just said.
    if (!bag?.length) this.bags.set(cause, (bag = LINES[cause].map((_, i) => i).filter((i) => i !== this.last.get(cause))));
    const pick = bag.splice(this.rng.int(0, bag.length - 1), 1)[0]!;
    this.last.set(cause, pick);
    return LINES[cause][pick]![hindi ? 1 : 0];
  }
  /** Somebody else talks now: a story line, for example. */
  hush(seconds: number) {
    this.quiet = Math.max(this.quiet, seconds);
  }
  step(dt: number, moving: boolean, hindi = false): string | null {
    this.clock += dt;
    this.quiet = Math.max(0, this.quiet - dt);
    if (!moving) return null;
    this.smooth += dt;
    if (this.smooth < 15) return null;
    this.smooth = 0;
    return this.on("calm", hindi);
  }
}
