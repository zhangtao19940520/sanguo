import titleUrl from '../baye/assets/menu-stone-logo-v2.png';
import horizonUrl from '../baye/assets/menu-battlefield-horizon.png';
import artworkBounds from '../baye/assets/menu-artwork-bounds.json';

type Bounds = typeof artworkBounds.logo;

function TitleArtwork({ src, bounds, className }: { src: string; bounds: Bounds; className: string }) {
  return (
    <span className={`game-title-crop ${className}`} style={{ aspectRatio: `${bounds.cropWidth} / ${bounds.cropHeight}` }} aria-hidden="true">
      <img src={src} alt="" width={bounds.width} height={bounds.height} fetchPriority="high" style={{
        width: `${bounds.width / bounds.cropWidth * 100}%`,
        left: `${-bounds.x / bounds.cropWidth * 100}%`,
        top: `${-bounds.y / bounds.cropHeight * 100}%`,
      }} />
    </span>
  );
}

export function GameTitle() {
  return (
    <h1 className="game-title" aria-label="新三国霸业">
      <TitleArtwork src={horizonUrl} bounds={artworkBounds.horizon} className="game-title-horizon" />
      <TitleArtwork src={titleUrl} bounds={artworkBounds.logo} className="game-title-logo" />
    </h1>
  );
}
