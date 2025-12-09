const RPC = require('discord-rpc');
const { execFile } = require('child_process');

const clientId = '1447793165565169807';
const rpc = new RPC.Client({ transport: 'ipc' });

const appleMusicScript = `
try
  tell application "Music"
    if it is running then
      if player state is playing then
        set trackName to name of current track
        set artistName to artist of current track
        set albumName to album of current track
        set trackDuration to duration of current track
        set trackPosition to player position
        return trackName & "|||" & artistName & "|||" & albumName & "|||" & trackPosition & "|||" & trackDuration
      else
        return "paused"
      end if
    else
      return "stopped"
    end if
  end tell
on error
  return "error"
end try
`;

const fetchAppleMusicTrack = () =>
  new Promise((resolve) => {
    execFile('osascript', ['-e', appleMusicScript], { timeout: 2000 }, (error, stdout) => {
      if (error) {
        console.error('Failed to query Apple Music:', error.message);
        resolve(null);
        return;
      }

      const output = stdout.trim();
      if (!output || output === 'stopped' || output === 'paused' || output === 'error') {
        resolve(null);
        return;
      }

      const [trackName, artistName, albumName, positionRaw, durationRaw] = output.split('|||');
      const position = Number(positionRaw);
      const duration = Number(durationRaw);

      resolve({
        trackName,
        artistName,
        albumName,
        position: Number.isFinite(position) ? position : undefined,
        duration: Number.isFinite(duration) ? duration : undefined,
      });
    });
  });

const buildActivity = (trackInfo) => {
  if (!trackInfo) {
    return {
      details: 'Idle on Apple Music',
      state: 'Listening',
    };
  }

  const { trackName, artistName, albumName, position, duration } = trackInfo;
  const now = Date.now();
  const timestamps = {};

  if (typeof position === 'number') {
    timestamps.startTimestamp = new Date(now - position * 1000);
    if (typeof duration === 'number' && duration > position) {
      timestamps.endTimestamp = new Date(now + (duration - position) * 1000);
    }
  }

  return {
    details: trackName || 'Unknown Track',
    state: artistName ? `by ${artistName}` : 'Apple Music',
    ...timestamps,
  };
};

const setPresence = async () => {
  const trackInfo = await fetchAppleMusicTrack();
  const activity = buildActivity(trackInfo);

  try {
    await rpc.setActivity(activity);
  } catch (error) {
    console.error('Failed to update presence:', error);
  }
};

rpc.on('ready', () => {
  console.log('Discord RPC connection ready');
  setPresence();
  setInterval(setPresence, 15_000);
});

rpc.login({ clientId }).catch((error) => {
  console.error('Discord RPC login failed:', error);
});
