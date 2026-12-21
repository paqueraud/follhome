// Enregistrement du son dans le navigateur (MediaRecorder).

/** Format accepté par le navigateur : MP4/AAC (iPhone) ou WebM/Opus (Android, ordinateur). */
export function formatEnregistrement(): { mime: string; extension: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const choix = [
    { mime: 'audio/mp4', extension: 'm4a' },
    { mime: 'audio/webm;codecs=opus', extension: 'webm' },
    { mime: 'audio/webm', extension: 'webm' },
    { mime: 'audio/ogg;codecs=opus', extension: 'ogg' },
  ];
  return choix.find((c) => MediaRecorder.isTypeSupported?.(c.mime)) ?? { mime: '', extension: 'webm' };
}

export function enregistrementPossible(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    formatEnregistrement() !== null
  );
}
