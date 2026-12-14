export interface IAudioControlsProps {
  isMuted: boolean
  onToggleMute: () => void
  onVolumeChange: (value: number) => void
  volume: number
}
