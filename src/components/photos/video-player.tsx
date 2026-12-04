import MuxPlayer from '@mux/mux-player-react/lazy'

type VideoPlayerProps = {
  src: string
  poster: string | null
  box: { width: number; height: number } | undefined
  onError: () => void
}

export function VideoPlayer({ src, poster, box, onError }: VideoPlayerProps) {
  const style = {
    ...(box ?? { width: '100%', height: '100%' }),
    aspectRatio: 'auto',
    '--media-object-fit': 'contain',
    '--controls-backdrop-color': 'transparent',
  } as const

  return (
    <MuxPlayer
      src={src}
      poster={poster ?? undefined}
      streamType="on-demand"
      autoPlay
      playsInline
      disableTracking
      disableCookies
      nohotkeys
      accentColor="#a8c7fa"
      primaryColor="#ffffff"
      secondaryColor="transparent"
      style={style}
      onError={onError}
    />
  )
}
