These tiny fixtures contain only synthetic browser test audio/video, generated with Chrome's `--use-fake-device-for-media-stream` flag. They contain no recordings of people.

- `short.webm`: about 4.5 seconds of synthetic Opus audio.
- `short.mp4`: less than a second of synthetic AAC audio, exercising the Safari recording format.
- `with-video.webm`: synthetic audio/video, exercising rejection of video containers.
- `over-60-seconds.webm`: the audio-only WebM fixture with its timestamp scale increased 16×, exercising actual-duration validation when a sender claims a shorter duration.

They are test inputs only and are never served by the frontend.
