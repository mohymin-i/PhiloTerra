import { useEffect } from 'react'
import { GlobeMap } from './map/GlobeMap'
import { SearchBox } from './components/SearchBox'
import { ExploreMenu } from './components/ExploreMenu'
import { LayerMenu } from './components/LayerMenu'
import { SettingsMenu } from './components/SettingsMenu'
import { AccountMenu, AccountProblem } from './components/AccountMenu'
import { resumeAccount } from './account/store'
import { ACCOUNTS_RELEASED } from './features'
import { PlaceHint, PlacePanel } from './components/PlacePanel'
import { TimeSlider } from './components/TimeSlider'
import { startUrlSync } from './state/syncUrl'
import { preloadLayers } from './layers/preload'
import { useAppStore } from './state/store'
import { WorldsHost } from './worlds/ui/WorldsHost'

export default function App() {
  useEffect(() => startUrlSync(), [])
  // Shared data and code for the layers that are on, so the first place opens quickly.
  useEffect(() => preloadLayers(useAppStore.getState().activeLayers), [])
  // Whoever was signed in here stays signed in.
  useEffect(() => (ACCOUNTS_RELEASED ? resumeAccount() : undefined), [])

  return (
    <div className="app">
      <main>
        <GlobeMap />
      </main>
      <header className="top-bar">
        <h1 className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          PhiloTerra
        </h1>
        <SearchBox />
        <ExploreMenu />
        <LayerMenu />
        {ACCOUNTS_RELEASED && <AccountMenu />}
        <SettingsMenu />
      </header>
      {ACCOUNTS_RELEASED && <AccountProblem />}
      <div className="bottom-stack">
        <PlaceHint />
        <PlacePanel />
        <TimeSlider />
      </div>
      <WorldsHost />
    </div>
  )
}
