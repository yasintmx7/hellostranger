const heights = [
  18, 32, 24, 44, 62, 36, 72, 48, 30, 58, 84, 46, 68, 96, 60, 40, 78, 52, 34, 66, 90, 56, 38, 74,
  48, 28, 54, 80, 44, 64, 36, 20,
];

export default function Waveform({ animated = false, progress, large = false }) {
  return (
    <div
      className={`waveform ${animated ? 'animated' : ''} ${large ? 'large' : ''}`}
      aria-hidden="true"
    >
      {heights.map((height, index) => (
        <i
          key={index}
          style={{
            height: `${height}%`,
            animationDelay: `${index * -0.11}s`,
            opacity: progress === undefined || index / heights.length <= progress ? 1 : 0.3,
          }}
        />
      ))}
    </div>
  );
}
