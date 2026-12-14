// gympick.kr 메인(루트) 화면
//  1) 링크트리(linktr.ee/gympick.official) 내용: 이름, 소개 3줄, 스토어 버튼 2개, 인스타그램
//  2) 스크롤 스크러빙 섹션: 화면을 고정해 두고, 스크롤 위치에 맞춰 짐픽 소개 영상
//     (GYMPICK_유튜브머신_04)의 프레임을 넘겨 영상이 재생되는 것처럼 보여준다.
// 디자인 토큰은 기존 styles.css(--ink, --lime, --line)를 그대로 쓴다.
import { gympickLogoSvg } from './logo.js';

// 영상 프레임: /landing/seq/f001.webp ~ f187.webp (8fps로 추출, 휴대폰 화면 부분만 잘라냄)
const FRAME_COUNT = 187;
const FRAME_W = 480;
const FRAME_H = 687;
const frameUrl = (i) => `/landing/seq/f${String(i + 1).padStart(3, '0')}.webp`;

export const LANDING_LINKS = {
  appStore: 'https://apps.apple.com/kr/app/gympick-%EC%A7%90%ED%94%BD/id6765884695',
  playStore: 'https://play.google.com/store/apps/details?id=com.gympick.app',
  instagram: 'https://instagram.com/gympick_official',
};

const INSTAGRAM_ICON = `
  <svg class="landing-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="5"></rect>
    <circle cx="12" cy="12" r="4"></circle>
    <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"></circle>
  </svg>`;

export function renderLandingHtml() {
  return `
    <section class="landing">
      <header class="landing-hero">
        ${gympickLogoSvg('#0a0a0a', 'landing-logo')}
        <ul class="landing-bio">
          <li><span class="landing-bio-emoji" aria-hidden="true">🏋️</span>머신, 찾고 · 기록하자</li>
          <li><span class="landing-bio-emoji" aria-hidden="true">📸</span>오운완 인증샷까지</li>
          <li><span class="landing-bio-emoji" aria-hidden="true">📍</span>내 주변 머신 찾기</li>
        </ul>
        <p class="landing-scroll-hint" aria-hidden="true">스크롤해서 보기<span>↓</span></p>
      </header>

      <div class="scrub-fade" aria-hidden="true"></div>
      <section class="scrub" id="scrub" aria-label="짐픽 사용 영상">
        <div class="scrub-sticky">
          <img class="scrub-flag" src="/landing/flag.webp" alt="" width="720" height="720" decoding="async" />
          <div class="scrub-stage">
            <div class="scrub-head">
              <span class="scrub-badge">${gympickLogoSvg('#0a0a0a', 'scrub-badge-logo')}</span>
              <p class="scrub-title">머신을 검색하면<br /><em>보유 헬스장이 나와요</em></p>
            </div>
            <canvas class="scrub-canvas" width="${FRAME_W}" height="${FRAME_H}" role="img"
              aria-label="머신 검색 → 브랜드 선택 → 머신 상세 → 보유 헬스장 지도 → 헬스장 보유 머신 화면"></canvas>
          </div>
          <div class="scrub-progress" aria-hidden="true"><span></span></div>
        </div>
      </section>

      <div class="landing-bottom">
        <nav class="landing-links" aria-label="짐픽 다운로드 및 SNS">
          <a class="landing-link landing-link--primary" href="${LANDING_LINKS.appStore}" target="_blank" rel="noopener">
            <span>App Store에서 다운로드하기</span>
          </a>
          <a class="landing-link landing-link--primary" href="${LANDING_LINKS.playStore}" target="_blank" rel="noopener">
            <span>Play Store에서 다운로드하기</span>
          </a>
          <a class="landing-link landing-link--outline" href="${LANDING_LINKS.instagram}" target="_blank" rel="noopener">
            ${INSTAGRAM_ICON}
            <span>Instagram @gympick_official</span>
          </a>
        </nav>

        <footer class="page-footer">
          <p>© GYMPICK(짐픽)</p>
        </footer>
      </div>
    </section>
  `;
}

// ── 스크롤 스크러빙 ─────────────────────────────────────────

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t); // smoothstep
/** p가 a→b 구간에서 0→1로 변하는 값 */
const seg = (p, a, b) => ease(clamp01((p - a) / (b - a)));

// 진행도(0~1) 구간
const FLAG_OUT = [0.0, 0.1]; // 깃발이 작아지며 사라짐
const STAGE_IN = [0.05, 0.13]; // 헤드라인 + 휴대폰 화면 등장
const VIDEO = [0.12, 0.97]; // 영상 프레임 재생 구간

function mountScrub(section) {
  const sticky = section.querySelector('.scrub-sticky');
  const flag = section.querySelector('.scrub-flag');
  const stage = section.querySelector('.scrub-stage');
  const canvas = section.querySelector('.scrub-canvas');
  const bar = section.querySelector('.scrub-progress span');
  const ctx = canvas.getContext('2d');

  // 프레임 로딩: 듬성듬성(8칸마다) 먼저 받고 점점 촘촘하게 — 빨리 스크롤해도
  // 가장 가까운 프레임이라도 보이도록.
  const frames = new Array(FRAME_COUNT);
  const loaded = new Uint8Array(FRAME_COUNT);
  const order = [];
  const seen = new Set();
  for (const step of [8, 4, 2, 1]) {
    for (let i = 0; i < FRAME_COUNT; i += step) {
      if (!seen.has(i)) {
        seen.add(i);
        order.push(i);
      }
    }
  }

  let currentFrame = -1;
  let wantedFrame = 0;

  function nearestLoaded(i) {
    if (loaded[i]) return i;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && loaded[i - d]) return i - d;
      if (i + d < FRAME_COUNT && loaded[i + d]) return i + d;
    }
    return -1;
  }

  function draw(i) {
    const f = nearestLoaded(i);
    if (f < 0 || f === currentFrame) return;
    currentFrame = f;
    ctx.drawImage(frames[f], 0, 0, FRAME_W, FRAME_H);
  }

  let cursor = 0;
  const PARALLEL = 6;
  function loadNext() {
    if (cursor >= order.length) return;
    const i = order[cursor++];
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      frames[i] = img;
      loaded[i] = 1;
      // 방금 받은 프레임이 지금 보여줘야 할 프레임에 더 가까우면 다시 그린다
      if (Math.abs(i - wantedFrame) < Math.abs(currentFrame - wantedFrame) || currentFrame < 0) {
        currentFrame = -1;
        draw(wantedFrame);
      }
      loadNext();
    };
    img.onerror = loadNext;
    img.src = frameUrl(i);
  }

  // 섹션이 가까워질 때부터 프레임을 받는다 (첫 화면 로딩을 가볍게)
  let started = false;
  function startLoading() {
    if (started) return;
    started = true;
    for (let k = 0; k < PARALLEL; k++) loadNext();
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startLoading();
          io.disconnect();
        }
      },
      { rootMargin: '150% 0px' }
    );
    io.observe(section);
  } else {
    startLoading();
  }

  let ticking = false;
  function update() {
    ticking = false;
    const rect = section.getBoundingClientRect();
    const total = rect.height - sticky.offsetHeight;
    const p = total > 0 ? clamp01(-rect.top / total) : 0;

    // 깃발: 크게 시작 → 작아지며 위로 빠지고 사라짐
    const f = seg(p, FLAG_OUT[0], FLAG_OUT[1]);
    flag.style.opacity = String(1 - f);
    flag.style.transform = `translate(-50%, -50%) translateY(${-f * 18}vh) scale(${1 - f * 0.55}) rotate(${-f * 8}deg)`;

    // 헤드라인 + 휴대폰 화면: 아래에서 떠오름
    const s = seg(p, STAGE_IN[0], STAGE_IN[1]);
    stage.style.opacity = String(s);
    stage.style.transform = `translateY(${(1 - s) * 8}vh) scale(${0.94 + s * 0.06})`;

    // 영상 프레임
    const v = clamp01((p - VIDEO[0]) / (VIDEO[1] - VIDEO[0]));
    wantedFrame = Math.round(v * (FRAME_COUNT - 1));
    draw(wantedFrame);

    bar.style.transform = `scaleX(${v})`;
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
}

/** 루트(/) 진입 시 호출 — 랜딩을 그리고, 중복되는 하단 '앱에서 보기' 바는 숨긴다. */
export function mountLanding(root) {
  document.title = 'GYMPICK(짐픽) — 머신, 찾고 · 기록하자';
  const bar = document.getElementById('store-cta-bar');
  if (bar) bar.hidden = true;
  root.classList.add('root--landing');
  document.body.classList.add('is-landing');
  root.innerHTML = renderLandingHtml();
  mountScrub(root.querySelector('#scrub'));
}
