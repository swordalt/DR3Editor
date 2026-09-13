// Chart time <-> media time. These two are pure offset arithmetic and nothing else.
//
// There used to be a third axis here: MP3 gapless (LAME/Xing) encoder-delay and padding
// detection, which produced a per-file correction (mediaStartTime / effectiveDuration /
// isMediaClockReliable) so an MP3's element clock could be trusted. It was dead code. Every
// audio file is transcoded to OGG before it ever reaches a media element -- on import in
// App.tsx and on in-editor replacement in Editor.tsx, both of which hard-fail rather than fall
// back to the original -- so the detection never had an MP3 to run on and the correction was
// always the identity. Worse, it was applied inconsistently (getIntendedPlaybackTime honoured
// isMediaClockReliable, getSongPlaybackTime did not), which meant two sync paths would have
// disagreed had it ever fired. If a raw, non-transcoded playback path is ever added, the
// correction has to come back with it -- and be threaded through every one of these call sites,
// not just some.

export const getMediaTimeFromPlaybackTime = (
  playbackTime: number,
  offsetInSeconds: number,
) => Math.max(0, playbackTime - offsetInSeconds);

export const getPlaybackTimeFromMediaTime = (
  mediaTime: number,
  offsetInSeconds: number,
) => Math.max(0, mediaTime + offsetInSeconds);
