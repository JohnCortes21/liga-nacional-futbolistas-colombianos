const menuButton = document.querySelector('.menu-button');
const navigation = document.querySelector('#nav');

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!open));
    navigation.classList.toggle('is-open', !open);
  });
  navigation.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      menuButton.setAttribute('aria-expanded', 'false');
      navigation.classList.remove('is-open');
    });
  });
}

const revealTargets = document.querySelectorAll(
  '.intro-grid, .metric-grid article, .season-heading, .schedule article, .players-heading, .player-grid article, .alliances > div, .contact > div'
);

revealTargets.forEach((element) => element.classList.add('reveal'));

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.14 });

revealTargets.forEach((element) => observer.observe(element));

const heroVisual = document.querySelector('.hero-visual');
if (heroVisual && window.matchMedia('(pointer: fine)').matches) {
  heroVisual.addEventListener('mousemove', (event) => {
    const bounds = heroVisual.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    heroVisual.style.transform = `perspective(900px) rotateY(${x * 5}deg) rotateX(${y * -5}deg)`;
  });
  heroVisual.addEventListener('mouseleave', () => {
    heroVisual.style.transform = '';
  });
}

const heroVideo = document.querySelector('.hero-video');
if (heroVideo) {
  heroVideo.autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const matchStrip = document.querySelector('#match-strip');
const liveUpdated = document.querySelector('#live-updated');

function bogotaDate(dateValue) {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: 'short'
  }).format(new Date(dateValue)).replace('.', '').toUpperCase();
}

function bogotaTime(dateValue) {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(dateValue)).replace(/\s/g, '');
}

function makeTeam(teamData) {
  const team = document.createElement('div');
  team.className = 'match-team';

  const logoUrl = teamData?.logo
    || teamData?.logos?.find((logo) => logo.rel?.includes('default'))?.href
    || teamData?.logos?.[0]?.href;

  if (logoUrl) {
    const logoWrap = document.createElement('span');
    logoWrap.className = 'match-team-logo';
    logoWrap.textContent = (teamData?.abbreviation || teamData?.displayName || '?').slice(0, 3);

    const logo = document.createElement('img');
    logo.src = logoUrl;
    logo.alt = '';
    logo.loading = 'lazy';
    logo.decoding = 'async';
    logo.addEventListener('load', () => logoWrap.classList.add('has-image'));
    logo.addEventListener('error', () => logoWrap.classList.remove('has-image'));
    logoWrap.appendChild(logo);
    team.appendChild(logoWrap);
  }

  const name = document.createElement('span');
  name.textContent = teamData?.abbreviation || teamData?.displayName || 'Por confirmar';
  team.appendChild(name);
  return team;
}

async function loadColombianMatches() {
  if (!matchStrip) return;

  try {
    const today = new Date();
    const dateRequests = [];

    for (let offset = -3; offset <= 7; offset += 1) {
      const date = new Date(today);
      date.setDate(date.getDate() + offset);
      const dateString = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
      ].join('');
      dateRequests.push(
        fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/col.1/scoreboard?dates=${dateString}&limit=25&lang=es`, { cache: 'no-store' }),
        fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/col.2/scoreboard?dates=${dateString}&limit=25&lang=es`, { cache: 'no-store' })
      );
    }

    const responses = await Promise.allSettled(dateRequests);
    const payloads = await Promise.all(
      responses
        .filter((result) => result.status === 'fulfilled' && result.value.ok)
        .map((result) => result.value.json())
    );

    const teamIds = ['5264', '4815', '6137', '8109', '2919', '5489', '6136', '6141'];
    const teamResponses = await Promise.allSettled(
      teamIds.map((teamId) =>
        fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/col.1/teams/${teamId}/schedule?lang=es`, { cache: 'no-store' })
      )
    );
    const teamPayloads = await Promise.all(
      teamResponses
        .filter((result) => result.status === 'fulfilled' && result.value.ok)
        .map((result) => result.value.json())
    );
    teamPayloads.forEach((payload) => {
      payload._leagueName = 'Liga BetPlay Dimayor';
    });
    payloads.push(...teamPayloads);

    const uniqueEvents = new Map();
    payloads.forEach((payload) => {
      (payload.events || []).forEach((event) => {
        event._leagueName = payload.leagues?.[0]?.name || payload._leagueName || 'Fútbol colombiano';
        if (!uniqueEvents.has(event.id)) uniqueEvents.set(event.id, event);
      });
    });

    const events = [...uniqueEvents.values()]
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 12);
    matchStrip.replaceChildren();

    if (!events.length) {
      const empty = document.createElement('article');
      empty.className = 'match-empty';
      empty.textContent = 'No hay partidos disponibles en este momento.';
      matchStrip.appendChild(empty);
    } else {
      events.forEach((event) => {
        const competition = event.competitions?.[0];
        const competitors = competition?.competitors || [];
        const home = competitors.find((item) => item.homeAway === 'home');
        const away = competitors.find((item) => item.homeAway === 'away');
        const status = event.status?.type;
        const isLive = status?.state === 'in';
        const isFinal = status?.completed || status?.state === 'post';

        const card = document.createElement('article');
        card.className = 'match-card';
        card.classList.toggle('match-live', isLive);

        const league = document.createElement('div');
        league.className = 'match-league';
        league.textContent = event._leagueName || 'Fútbol colombiano';
        card.appendChild(league);

        card.appendChild(makeTeam(home?.team));

        const center = document.createElement('div');
        center.className = 'match-center';

        if (isFinal || isLive) {
          const score = document.createElement('strong');
          score.className = 'match-score';
          score.textContent = `${home?.score ?? '-'} - ${away?.score ?? '-'}`;
          center.appendChild(score);
          if (isLive) {
            const state = document.createElement('span');
            state.className = 'match-state';
            state.textContent = status?.shortDetail || 'En juego';
            center.appendChild(state);
          }
        } else {
          const date = document.createElement('span');
          date.className = 'match-date';
          date.textContent = bogotaDate(event.date);
          const time = document.createElement('span');
          time.className = 'match-time';
          time.textContent = bogotaTime(event.date);
          center.appendChild(date);
          center.appendChild(time);
        }

        card.appendChild(center);
        card.appendChild(makeTeam(away?.team));
        matchStrip.appendChild(card);
      });
    }

    if (liveUpdated) {
      liveUpdated.textContent = `Actualizado ${bogotaTime(new Date())}`;
    }
  } catch (error) {
    console.error('No se pudieron cargar los partidos:', error);
    matchStrip.replaceChildren();
    const empty = document.createElement('article');
    empty.className = 'match-empty';
    empty.textContent = 'La actualización estará disponible cuando se restablezca la conexión.';
    matchStrip.appendChild(empty);
    if (liveUpdated) liveUpdated.textContent = 'Conexión intermitente';
  }
}

loadColombianMatches();
window.setInterval(loadColombianMatches, 30000);
