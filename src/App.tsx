import { useEffect } from 'react'
import { GlobeMap } from './map/GlobeMap'
import { SearchBox } from './components/SearchBox'
import { ExploreMenu } from './components/ExploreMenu'
import { LayerMenu } from './components/LayerMenu'
import { PlacePanel } from './components/PlacePanel'
import { TimeSlider } from './components/TimeSlider'
import { startUrlSync } from './state/syncUrl'

export default function App() {
  useEffect(() => startUrlSync(), [])

  return (
    <div className="app">
      <GlobeMap />
      <div className="top-bar">
        <h1 className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          PhiloTerra
        </h1>
        <SearchBox />
        <ExploreMenu />
        <LayerMenu />
      </div>
      <div className="bottom-stack">
        <PlacePanel />
        <TimeSlider />
      </div>
    </div>
  )
}
