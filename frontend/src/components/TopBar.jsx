// Pasek górny: nazwa aplikacji, wyszukiwarka, przyciski „O danych” i „Podkład” oraz wybór poziomu, trybu mapy i ugrupowania.
// Nie ma własnego stanu – wartości i funkcje do ich zmiany dostaje propsami z App.jsx.

import { groupsInAnyYear, groupById } from '../data/derive';
import { LEVEL_LABELS, MODE_LABELS } from '../labels';
import { SearchBox } from './SearchBox';

const LEVELS = ['gminy', 'powiaty', 'wojewodztwa'];
const MODES = ['winner', 'party', 'turnout', 'change', 'lisa'];
const MODE_HINTS = {
  winner: 'Ugrupowanie z największą liczbą głosów w jednostce',
  party: 'Udział wybranego ugrupowania w głosach ważnych',
  turnout: 'Karty wydane / uprawnieni',
  change: 'Różnica udziału między dwoma wyborami (punkty procentowe)',
  lisa: 'Lokalne wskaźniki autokorelacji przestrzennej (Anselin) – klastry gmin',
};

/** Klasa CSS przycisku: „on” oznacza przycisk aktualnie wybrany. */
function buttonClass(baseClass, isActive) {
  if (isActive) {
    return (baseClass + ' on').trim();
  }
  return baseClass;
}

function levelButtons(props) {
  const buttons = [];
  for (const level of LEVELS) {
    // klastry LISA są policzone tylko dla gmin, więc w tym trybie inne poziomy są wyłączone
    const disabled = props.mode === 'lisa' && level !== 'gminy';
    buttons.push(
      <button key={level} className={buttonClass('', level === props.level)} disabled={disabled} onClick={() => props.onLevelChange(level)}>
        {LEVEL_LABELS[level]}
      </button>,
    );
  }
  return buttons;
}

function modeButtons(props) {
  const buttons = [];
  for (const mode of MODES) {
    buttons.push(
      <button key={mode} className={buttonClass('', mode === props.mode)} title={MODE_HINTS[mode]} onClick={() => props.onModeChange(mode)}>
        {MODE_LABELS[mode]}
      </button>,
    );
  }
  return buttons;
}

/** Lista ugrupowań do wyboru; frekwencja tylko w trybach „zmiana” i „LISA”. */
function partyOptions(meta, mode) {
  const options = [];
  if (mode === 'change' || mode === 'lisa') {
    options.push(<option key="turnout" value="turnout">Frekwencja</option>);
  }
  for (const groupId of groupsInAnyYear(meta)) {
    const group = groupById(meta, groupId);
    options.push(<option key={groupId} value={groupId}>{group.short} — {group.name}</option>);
  }
  return options;
}

function yearOptions(years) {
  const options = [];
  for (const year of years) {
    options.push(<option key={year} value={year}>{year}</option>);
  }
  return options;
}

export function TopBar(props) {
  const showPartySelect = props.mode === 'party' || props.mode === 'change' || props.mode === 'lisa';

  // drugi klik w „O danych” zamyka panel
  function toggleAbout() {
    if (props.panel === 'about') {
      props.onPanelChange(null);
    } else {
      props.onPanelChange('about');
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-row">
        <div className="brand">
          <span className="brand-mark" />
          <div>
            <div className="brand-title">Atlas wyborczy</div>
            <div className="brand-sub">Sejm RP 2005–2023 · gminy, powiaty, województwa</div>
          </div>
        </div>
        <SearchBox meta={props.meta} onPick={props.onSearchPick} />
        <div className="actions">
          <button className={buttonClass('btn', props.panel === 'about')} onClick={toggleAbout}>O danych</button>
          <button className={buttonClass('btn', props.basemap)} onClick={() => props.onBasemapChange(!props.basemap)}>Podkład</button>
        </div>
      </div>

      <div className="topbar-row sub">
        <div className="seg">{levelButtons(props)}</div>
        <div className="seg">{modeButtons(props)}</div>
        {showPartySelect && (
          <select className="select" value={props.party} onChange={(event) => props.onPartyChange(event.target.value)}>
            {partyOptions(props.meta, props.mode)}
          </select>
        )}
        {props.mode === 'change' && (
          <label className="inline">
            względem
            <select className="select" value={props.year2} onChange={(event) => props.onYear2Change(Number(event.target.value))}>
              {yearOptions(props.meta.years)}
            </select>
          </label>
        )}
        <span className="hint muted">{MODE_HINTS[props.mode]}</span>
      </div>
    </header>
  );
}
