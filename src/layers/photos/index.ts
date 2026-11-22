import type { LayerDef } from '../types'
import { PhotosPanel } from './PhotosPanel'

export const photosLayer: LayerDef = {
  id: 'photos',
  name: 'Photos',
  category: 'Place',
  description: 'Geotagged photos from Wikimedia Commons.',
  Panel: PhotosPanel,
}
