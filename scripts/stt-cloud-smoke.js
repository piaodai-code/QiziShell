const https = require('https');
const {
  ffmpegReleaseUrl,
  resolveHttpLocation,
  cloudTranscriptionEndpoint,
  cloudRequestPlan,
  normalizeSttCloudModel,
  normalizeSttCloudUrl,
  normalizeSttProvider,
} = require('../stt-manager');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

check(ffmpegReleaseUrl('arm64') === 'https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/release/ffmpeg.zip',
  'arm64 ffmpeg should use the martin-riedl release redirect');
check(ffmpegReleaseUrl('x64').includes('/macos/amd64/'), 'intel ffmpeg should use the amd64 build');
check(!ffmpegReleaseUrl('arm64').includes('evermeet.cx'), 'the removed evermeet address must stay unused');

const redirectUrl = ffmpegReleaseUrl('arm64');
const resolved = resolveHttpLocation(redirectUrl, '/download/macos/arm64/1795207104_9.1/ffmpeg.zip');
check(resolved === 'https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip',
  `relative redirect was not resolved: ${resolved}`);

check(cloudTranscriptionEndpoint('https://api.openai.com/v1/') === 'https://api.openai.com/v1/audio/transcriptions',
  'a /v1 base should gain the transcription path');
check(cloudTranscriptionEndpoint('https://example.com/v1/audio/transcriptions') === 'https://example.com/v1/audio/transcriptions',
  'an endpoint that already names transcriptions should stay as written');
const generation = 'https://token-plan.example.com/api/v1/services/aigc/multimodal-generation/generation';
const generationPlan = cloudRequestPlan(generation);
check(generationPlan?.kind === 'dashscope-asr' && generationPlan.endpoint === generation,
  'a full generation address should be called as written');
check(cloudTranscriptionEndpoint('javascript:alert(1)') === '', 'a non-http address must be rejected');
check(normalizeSttCloudUrl('http://127.0.0.1:9000/v1') === 'http://127.0.0.1:9000/v1', 'a local http endpoint is allowed');
check(normalizeSttCloudModel('gpt-4o-mini-transcribe') === 'gpt-4o-mini-transcribe', 'the default cloud model should be accepted');
check(normalizeSttCloudModel('bad model') === '', 'a model name with a space should be rejected');
check(normalizeSttProvider('cloud') === 'cloud' && normalizeSttProvider('nope') === 'local', 'provider should only be local or cloud');

function request(url, method) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers: { 'User-Agent': 'QiziShell' } }, (response) => {
      response.resume();
      resolve({ status: response.statusCode || 0, location: response.headers.location || '' });
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  const first = await request(redirectUrl, 'GET');
  check(first.status >= 300 && first.status < 400 && first.location, `ffmpeg redirect failed: ${first.status}`);
  const zipUrl = resolveHttpLocation(redirectUrl, first.location);
  const zip = await request(zipUrl, 'HEAD');
  check(zip.status === 200, `ffmpeg zip was not reachable: ${zip.status} ${zipUrl}`);
  console.log('stt cloud smoke ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
