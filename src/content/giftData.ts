export type AttachmentId = 'silki' | 'glossi' | 'coanda' | 'diffuser' | 'concentrator';

export interface RitualStep {
  label: string;
  led: 'wet' | 'dry' | 'cool';
  detail: string;
}

export interface AttachmentChapter {
  id: AttachmentId;
  name: string;
  headline: string;
  summary: string;
  forMars: string;
  video: string;
  poster: string;
  surface: 'porcelain' | 'rose' | 'plum';
  defaultFlex: boolean;
  defaultMode: 'wet' | 'dry';
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  specs: string[];
  ritual: RitualStep[];
}

export interface StylePreset {
  id: string;
  title: string;
  mood: string;
  attachment: AttachmentId;
  steps: string[];
  finishNote: string;
}

export const ATTACHMENTS: AttachmentChapter[] = [
  {
    id: 'silki',
    name: 'Silki',
    headline: 'Wet-to-dry glass hair, without the scorch',
    summary:
      'Heat-controlled champagne ceramic plates paired with directional high-speed airflow dry and straighten damp hair in one quiet pass — never crossing 150°C in Wet Mode.',
    forMars:
      'No separate blow-dry before straightening, and no flattened roots. Just soft, mirror-gloss straightness that still moves.',
    video: 'media/demo_silki.mp4',
    poster: 'media/poster_silki.webp',
    surface: 'porcelain',
    defaultFlex: false,
    defaultMode: 'wet',
    cameraPos: [2.4, 1.0, 7.25],
    cameraTarget: [0, 0.48, 0],
    specs: ['Wet & Dry Ceramic Plates', '≤150°C Wet-to-Dry', 'Up to 2× Shine'],
    ritual: [
      {
        label: 'Damp pass',
        led: 'wet',
        detail: 'Start at ~70% dry in Wet Mode (blue light). Point airflow downward and glide smoothly from root to tip.',
      },
      {
        label: 'Gloss Lock',
        led: 'dry',
        detail: 'Switch to Dry Mode (green light) for one silky finishing pass that seals the cuticle all day.',
      },
      {
        label: 'Set the shine',
        led: 'cool',
        detail: 'Hold Cool Shot for five seconds to lock the smooth finish without extra heat.',
      },
    ],
  },
  {
    id: 'glossi',
    name: 'Glossi',
    headline: 'A bouncy salon blowout in one hand',
    summary:
      'A sculpted teardrop brush combining heated ceramic smoothing ribs on one side and cushioned detangling bristles on the other — built to lift roots and polish ends simultaneously.',
    forMars:
      'Zero wrestling with a separate round brush and dryer. One smooth twist away from your face gives soft, frizz-free volume.',
    video: 'media/demo_glossi.mp4',
    poster: 'media/poster_glossi.webp',
    surface: 'plum',
    defaultFlex: false,
    defaultMode: 'dry',
    cameraPos: [-2.45, 0.95, 7.0],
    cameraTarget: [0, 0.40, 0],
    specs: ['Teardrop Ceramic + Bristles', 'Root Lift & Bounce', 'Gloss Lock Finish'],
    ritual: [
      {
        label: 'Lift the crown',
        led: 'wet',
        detail: 'In Wet Mode, tuck the ceramic edge close to the root for a few seconds, then lift upward.',
      },
      {
        label: 'Polish the ends',
        led: 'dry',
        detail: 'Switch to Dry Mode (green light) and rotate 360° under each section for a soft flicked finish.',
      },
      {
        label: 'Lock the bounce',
        led: 'cool',
        detail: 'Tap Cool Shot before unrolling each section so the volume holds through dinner.',
      },
    ],
  },
  {
    id: 'coanda',
    name: 'Coanda Curlers',
    headline: 'Air wraps the curl for you',
    summary:
      'Two 32 mm directional barrels (left and right) use the Coanda aerodynamic effect to draw damp hair around the barrel automatically — shaping soft waves and curls in seconds.',
    forMars:
      'Hold a strand near the barrel and watch the airflow do the wrapping itself. Effortless curls without burning your fingers.',
    video: 'media/demo_coanda.mp4',
    poster: 'media/poster_coanda.webp',
    surface: 'rose',
    defaultFlex: false,
    defaultMode: 'wet',
    cameraPos: [2.35, 1.0, 7.25],
    cameraTarget: [0, 0.46, 0],
    specs: ['Left & Right 32 mm Barrels', 'Coanda Auto-Wrap Air', 'Cool-Touch Gold Tips'],
    ritual: [
      {
        label: 'Wrap with air',
        led: 'wet',
        detail: 'On 80% dry hair, bring the ends near the barrel — the Coanda stream catches and wraps the lock.',
      },
      {
        label: 'Hold 10 seconds',
        led: 'dry',
        detail: 'Let warm airflow gently shape the curl evenly without clamping or creasing.',
      },
      {
        label: 'Cool Shot release',
        led: 'cool',
        detail: 'Hold Cool Shot for 10 seconds, switch off, and slide the barrel straight down to reveal the wave.',
      },
    ],
  },
  {
    id: 'diffuser',
    name: 'Curl Diffuser',
    headline: 'Soft, even air for natural texture',
    summary:
      'The HD6052SEU kit includes the sculpted 7-petal Curl-Defining Diffuser with concentric vents and tapering prongs that cradle natural waves and curls from root to tip.',
    forMars:
      'Disperses warm air gently so natural texture dries full, touchable, and defined — never blown apart or frizzy.',
    video: 'media/demo_diffuser.mp4',
    poster: 'media/poster_diffuser.webp',
    surface: 'porcelain',
    defaultFlex: true,
    defaultMode: 'wet',
    cameraPos: [2.4, 1.55, 5.9],
    cameraTarget: [0.45, 0.12, 0],
    specs: ['Included in HD6052SEU', '7-Petal Airflow Bowl', 'Root-to-Tip Prongs'],
    ritual: [
      {
        label: 'Flex to dryer',
        led: 'wet',
        detail: 'Twist the gold head 90° into hair-dryer form and snap the petal diffuser straight on.',
      },
      {
        label: 'Cup & lift',
        led: 'wet',
        detail: 'Use low airflow and Scalp Shield warmth to cradle curls upward toward the roots.',
      },
      {
        label: 'Soft set',
        led: 'cool',
        detail: 'Finish with Cool Shot before scrunching for weightless, defined curls.',
      },
    ],
  },
  {
    id: 'concentrator',
    name: 'Concentrator',
    headline: 'One twist turns the wand into a 1,400W dryer',
    summary:
      'Rotate the brushed champagne-gold head 90° and click on the flared Styling Concentrator for fast rough-drying, sleek directional smoothing, and Scalp Shield root comfort.',
    forMars:
      'Replaces a bulky separate hair dryer completely — with a 2.44 m swivel cord and a tailored storage case to keep all five tools tidy.',
    video: 'media/demo_concentrator.mp4',
    poster: 'media/poster_concentrator.webp',
    surface: 'plum',
    defaultFlex: true,
    defaultMode: 'wet',
    cameraPos: [2.35, 0.65, 6.15],
    cameraTarget: [0.55, 0.05, 0],
    specs: ['90° Flex Hinge', '1,400W · 0.74 kg', 'Scalp Shield + Storage Case'],
    ritual: [
      {
        label: 'Rough dry fast',
        led: 'wet',
        detail: 'Flex the wand 90° and take hair from towel-wet to ~70% dry in minutes.',
      },
      {
        label: 'Scalp Shield',
        led: 'wet',
        detail: 'Automatically softens air temperature near your roots so drying stays cosy and gentle.',
      },
      {
        label: 'Smooth finish',
        led: 'cool',
        detail: 'Angle the flared nozzle downward with Cool Shot to calm any last flyaways.',
      },
    ],
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'glass-sleek',
    title: 'Glass-hair sleek',
    mood: 'Calm, glossy, and effortless',
    attachment: 'silki',
    steps: [
      'Rough-dry to ~70% with the wand flexed 90°',
      'Snap on Silki in Wet Mode (blue LED) for one slow root-to-tip pass',
      'Finish on Dry Mode (green LED) with Gloss Lock + Cool Shot',
    ],
    finishNote: 'Mirror shine without flattening your natural root lift.',
  },
  {
    id: 'salon-blowout',
    title: 'Bouncy salon blowout',
    mood: 'Soft volume and tucked ends',
    attachment: 'glossi',
    steps: [
      'Rough-dry to ~70% with Scalp Shield on',
      'Clip on Glossi and lift each section at the crown with the ceramic edge',
      'Roll the ends under on Dry Mode, then lock with Cool Shot',
    ],
    finishNote: 'Looks like you just walked out of a salon in ten minutes.',
  },
  {
    id: 'coanda-waves',
    title: 'Soft Coanda waves',
    mood: 'Airy movement that lasts',
    attachment: 'coanda',
    steps: [
      'Leave hair slightly damp (~80% dry) and clip on the Left or Right 32 mm barrel',
      'Let the Coanda airflow wrap each lock automatically for 10 seconds',
      'Hold Cool Shot for 10 seconds before sliding the barrel down',
    ],
    finishNote: 'Brush lightly with your fingers once cool for soft winter waves.',
  },
  {
    id: 'natural-curls',
    title: 'Defined natural curls',
    mood: 'Cosy, touchable, zero frizz',
    attachment: 'diffuser',
    steps: [
      'Flex the champagne-gold head 90° and click on the Curl-Defining Diffuser',
      'Use low airflow and gentle warmth to cradle sections from ends to roots',
      'Set with Cool Shot so every curl stays soft and springy',
    ],
    finishNote: 'Even warmth from root to tip with zero halo frizz.',
  },
];

export const DELIVERY_TARGET_ISO = '2027-01-04T09:00:00+01:00';
