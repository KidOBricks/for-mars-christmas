import './styles/tokens.css';
import './styles/main.css';
import {
  ATTACHMENTS,
  DELIVERY_TARGET_ISO,
  STYLE_PRESETS,
  type AttachmentId,
} from './content/giftData';
import { SoundEngine } from './audio/soundEngine';
import { SnowCanvas } from './scene/SnowCanvas';
import { SharkStage, type HeatMode } from './scene/SharkStage';

const sound = new SoundEngine();
let stage: SharkStage | null = null;
let snow: SnowCanvas | null = null;
let currentAttachment: AttachmentId = 'silki';
let currentHeatMode: HeatMode = 'wet';

function initSnow(): void {
  const canvas = document.getElementById('snow-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  snow = new SnowCanvas(canvas);
  snow.start();
}

function initUnwrapGate(): void {
  const gate = document.getElementById('unwrap-gate');
  const sealBtn = document.getElementById('wax-seal-btn');
  const experience = document.getElementById('experience');
  const audioBtn = document.getElementById('audio-toggle');
  if (!gate || !sealBtn || !experience || !audioBtn) return;

  const openGift = () => {
    if (gate.classList.contains('is-opening') || gate.classList.contains('is-opened')) return;
    sound.playUnwrapChord();
    sound.startMusicBox();
    snow?.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.5);

    gate.classList.add('is-opening');
    document.body.dataset.state = 'open';
    experience.removeAttribute('aria-hidden');
    audioBtn.hidden = false;

    // Ensure hero video plays immediately on mobile after user gesture
    const heroVideo = document.querySelector<HTMLVideoElement>('.hero__video');
    void heroVideo?.play().catch(() => {});

    window.setTimeout(() => {
      gate.classList.add('is-opened');
    }, 1050);
  };

  sealBtn.addEventListener('click', openGift);

  // Audio mute/unmute toggle
  const audioLabel = document.getElementById('audio-toggle-label');
  audioBtn.addEventListener('click', () => {
    sound.unlock();
    const muted = sound.toggleMute();
    audioBtn.setAttribute('aria-pressed', String(muted));
    if (audioLabel) {
      audioLabel.textContent = muted ? 'Sound off' : 'Sound on';
    }
  });

  // Replay unwrap from the letter footer
  const replayBtn = document.getElementById('replay-btn');
  replayBtn?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    gate.classList.remove('is-opened', 'is-opening');
    document.body.dataset.state = 'sealed';
    experience.setAttribute('aria-hidden', 'true');
  });
}

function updateStudioReadout(): void {
  const item = ATTACHMENTS.find((a) => a.id === currentAttachment);
  const nameEl = document.getElementById('readout-name');
  const modeEl = document.getElementById('readout-mode');
  const noteEl = document.getElementById('studio-note');
  if (!item || !nameEl || !modeEl || !noteEl) return;

  nameEl.textContent = item.name;
  const flexText = stage?.isFlexed() ? '90° Dryer' : 'Wand';
  const modeText = currentHeatMode === 'wet' ? 'Wet Mode · ≤150°C' : 'Dry · Gloss Lock';
  modeEl.textContent = `${flexText} · ${modeText}`;

  noteEl.innerHTML = `
    <p>${item.summary}</p>
    <p>${item.forMars}</p>
    <div class="studio__specs">
      ${item.specs.map((s) => `<span class="studio__spec-tag">${s}</span>`).join('')}
    </div>
  `;
}

function selectStudioAttachment(id: AttachmentId, playSound = true): void {
  const item = ATTACHMENTS.find((a) => a.id === id);
  if (!item) return;

  currentAttachment = id;
  stage?.setAttachment(id, true);
  stage?.setFlexed(item.defaultFlex);
  currentHeatMode = item.defaultMode;
  stage?.setHeatMode(currentHeatMode);

  // Sync UI button states
  document.querySelectorAll<HTMLButtonElement>('#attachment-switcher .att-pill').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.id === id));
  });

  const flexBtn = document.getElementById('btn-flex');
  flexBtn?.setAttribute('aria-pressed', String(item.defaultFlex));

  syncHeatButton();
  updateStudioReadout();

  if (playSound) {
    sound.playMagneticSnap();
  }
}

function syncHeatButton(): void {
  const heatBtn = document.getElementById('btn-heat');
  const heatLbl = document.getElementById('btn-heat-label');
  if (!heatBtn || !heatLbl) return;

  const isDry = currentHeatMode === 'dry';
  heatBtn.classList.toggle('hw-btn--dry', isDry);
  heatBtn.classList.toggle('hw-btn--wet', !isDry);
  heatBtn.setAttribute('aria-pressed', String(isDry));
  heatLbl.textContent = isDry ? 'Gloss · Green LED' : 'Wet · Blue LED';
}

function initStudio(): void {
  const stageEl = document.getElementById('three-stage');
  const switcher = document.getElementById('attachment-switcher');
  if (!stageEl || !switcher) return;

  stage = new SharkStage(stageEl);

  ATTACHMENTS.forEach((item, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'att-pill';
    btn.role = 'tab';
    btn.dataset.id = item.id;
    btn.setAttribute('aria-selected', String(index === 0));
    btn.textContent = item.name;
    btn.addEventListener('click', () => selectStudioAttachment(item.id, true));
    switcher.appendChild(btn);
  });

  const flexBtn = document.getElementById('btn-flex');
  flexBtn?.addEventListener('click', () => {
    if (!stage) return;
    const nextFlex = !stage.isFlexed();
    stage.setFlexed(nextFlex);
    flexBtn.setAttribute('aria-pressed', String(nextFlex));
    sound.playHingeFlex();
    updateStudioReadout();
  });

  const heatBtn = document.getElementById('btn-heat');
  heatBtn?.addEventListener('click', () => {
    currentHeatMode = currentHeatMode === 'wet' ? 'dry' : 'wet';
    stage?.setHeatMode(currentHeatMode);
    syncHeatButton();
    sound.playMagneticSnap();
    updateStudioReadout();
  });

  const airflowBtn = document.getElementById('btn-airflow');
  airflowBtn?.addEventListener('click', () => {
    stage?.triggerAirflowPulse();
    sound.playAirflowPulse();
  });

  updateStudioReadout();
}

function initChapters(): void {
  const container = document.getElementById('chapters-list');
  if (!container) return;

  const base = import.meta.env.BASE_URL;

  ATTACHMENTS.forEach((item, idx) => {
    const article = document.createElement('article');
    article.className = `chapter chapter--${item.surface}${idx % 2 === 1 ? ' chapter--reversed' : ''}`;
    article.id = `tool-${item.id}`;

    const firstStep = item.ritual[0];
    article.innerHTML = `
      <div class="chapter__inner">
        <figure class="chapter__media">
          <div class="chapter__video-frame">
            <video
              class="chapter__video"
              autoplay
              muted
              loop
              playsinline
              preload="metadata"
              poster="${base}${item.poster}"
              aria-label="3D animation demonstrating the Shark Glam ${item.name} attachment"
            >
              <source src="${base}${item.video}" type="video/mp4" />
            </video>
          </div>
        </figure>

        <div class="chapter__copy">
          <h3 class="chapter__name">${item.name}</h3>
          <p class="chapter__headline">${item.headline}</p>
          <p class="chapter__summary">${item.summary}</p>
          <p class="chapter__for-mars">${item.forMars}</p>

          <div class="chapter__specs">
            ${item.specs.map((s) => `<span class="spec-chip">${s}</span>`).join('')}
          </div>

          <div class="ritual-tabs" role="tablist" aria-label="${item.name} styling steps">
            ${item.ritual
              .map(
                (step, sIdx) => `
              <button
                type="button"
                class="ritual-tab"
                role="tab"
                data-step-idx="${sIdx}"
                aria-selected="${sIdx === 0}"
              >
                <span class="ritual-dot ritual-dot--${step.led}" aria-hidden="true"></span>
                <span>${step.label}</span>
              </button>
            `,
              )
              .join('')}
          </div>

          <p class="chapter__ritual-detail" aria-live="polite">${firstStep.detail}</p>

          <button type="button" class="chapter__try-3d" data-preview="${item.id}">
            Inspect ${item.name} in the 3D Studio &uarr;
          </button>
        </div>
      </div>
    `;

    // Wire interactive ritual step tabs
    const detailEl = article.querySelector<HTMLElement>('.chapter__ritual-detail');
    article.querySelectorAll<HTMLButtonElement>('.ritual-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const stepIdx = Number(tab.dataset.stepIdx ?? 0);
        const step = item.ritual[stepIdx];
        if (!step || !detailEl) return;
        article.querySelectorAll<HTMLButtonElement>('.ritual-tab').forEach((t) => {
          t.setAttribute('aria-selected', String(t === tab));
        });
        detailEl.textContent = step.detail;
        sound.playSparkleChime();
      });
    });

    // Jump straight back to the interactive 3D studio with that attachment snapped on!
    const jumpBtn = article.querySelector<HTMLButtonElement>('.chapter__try-3d');
    jumpBtn?.addEventListener('click', () => {
      selectStudioAttachment(item.id, true);
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    });

    container.appendChild(article);
  });

  // Fallback scroll-reveal for browsers without CSS Scroll-Driven Animations
  const supportsSDA = CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!supportsSDA && !reducedMotion) {
    const inners = container.querySelectorAll<HTMLElement>('.chapter__inner');
    inners.forEach((el) => el.classList.add('is-fallback-hidden'));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-fallback-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 },
    );
    inners.forEach((el) => io.observe(el));
  }

  // Keep videos smoothly playing when visible (battery-friendly mobile polish)
  const videoObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          void video.play().catch(() => {});
        } else {
          video.pause();
        }
      });
    },
    { threshold: 0.12 },
  );
  container.querySelectorAll<HTMLVideoElement>('video').forEach((v) => videoObserver.observe(v));
}

function initStylePicker(): void {
  const tabsEl = document.getElementById('looks-tabs');
  const panelEl = document.getElementById('looks-panel');
  if (!tabsEl || !panelEl) return;

  const renderLook = (presetId: string, withSound = false) => {
    const preset = STYLE_PRESETS.find((p) => p.id === presetId) ?? STYLE_PRESETS[0];
    tabsEl.querySelectorAll<HTMLButtonElement>('.look-tab').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.lookId === preset.id));
    });

    panelEl.innerHTML = `
      <p class="looks__mood">${preset.mood}</p>
      <ol class="looks__steps">
        ${preset.steps.map((s) => `<li>${s}</li>`).join('')}
      </ol>
      <div class="looks__footer">
        <p class="looks__finish">${preset.finishNote}</p>
        <button type="button" class="btn-ghost" id="look-preview-3d">
          Load this tool in 3D &uarr;
        </button>
      </div>
    `;

    panelEl.querySelector('#look-preview-3d')?.addEventListener('click', () => {
      selectStudioAttachment(preset.attachment, true);
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    });

    if (withSound) {
      sound.playSparkleChime();
    }
  };

  STYLE_PRESETS.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'look-tab';
    btn.dataset.lookId = preset.id;
    btn.setAttribute('aria-selected', String(idx === 0));
    btn.textContent = preset.title;
    btn.addEventListener('click', () => renderLook(preset.id, true));
    tabsEl.appendChild(btn);
  });

  renderLook(STYLE_PRESETS[0].id, false);
}

function initCountdownAndSparkle(): void {
  const targetMs = new Date(DELIVERY_TARGET_ISO).getTime();
  const dEl = document.getElementById('cd-days');
  const hEl = document.getElementById('cd-hours');
  const mEl = document.getElementById('cd-mins');
  const sEl = document.getElementById('cd-secs');

  const pad = (n: number) => String(Math.max(0, n)).padStart(2, '0');

  const tick = () => {
    const diff = Math.max(0, targetMs - Date.now());
    const days = Math.floor(diff / 86_400_000);
    const hours = Math.floor((diff % 86_400_000) / 3_600_000);
    const mins = Math.floor((diff % 3_600_000) / 60_000);
    const secs = Math.floor((diff % 60_000) / 1000);

    if (dEl) dEl.textContent = pad(days);
    if (hEl) hEl.textContent = pad(hours);
    if (mEl) mEl.textContent = pad(mins);
    if (sEl) sEl.textContent = pad(secs);
  };

  tick();
  window.setInterval(tick, 1000);

  const sparkleBtn = document.getElementById('sparkle-btn');
  sparkleBtn?.addEventListener('click', (ev) => {
    sound.playSparkleChime();
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    snow?.triggerBurst(rect.left + rect.width * 0.5, rect.top);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initSnow();
  initUnwrapGate();
  initStudio();
  initChapters();
  initStylePicker();
  initCountdownAndSparkle();
});
