(
// NOISEY MAKER 4.17 - curved motion memory + manual chord capture
// Based on working 4.8 audio/launch engine. One evaluation; start low.
// 4.17: motion recorder stores reshuffles + manually chosen chords.
// Curved XY playback and visible trails use ONE shared path evaluator;
// chord sequencer/random slots, click mapping and audio DSP stay intact.

// CLEANUP
if(~nm3Window.notNil, { ~nm3Window.close });
~nm3GravityButton = nil;
if(~nm3XYWindow.notNil, { ~nm3XYWindow.close });
if(~nm3SoundWindow.notNil, { ~nm3SoundWindow.close });
if(~nm3AmbientWindow.notNil, { ~nm3AmbientWindow.close });
if(~nm3ModWindow.notNil, { ~nm3ModWindow.close });
if(~nm3VoicesWindow.notNil, { ~nm3VoicesWindow.close });
if(~nm3SeqWindow.notNil, { ~nm3SeqWindow.close });
if(~nm3OrbitWindow.notNil, { ~nm3OrbitWindow.close });
if(~nm3WaveWindow.notNil, { ~nm3WaveWindow.close });
if(~nm3OrbitRoutine.notNil, { ~nm3OrbitRoutine.stop });
if(~nm3SeqRoutine.notNil, { ~nm3SeqRoutine.stop });
if(~nm3PathRoutine.notNil, { ~nm3PathRoutine.stop });
if(~nm3PathWindow.notNil, { ~nm3PathWindow.close });
if(~nm3Group.notNil, { ~nm3Group.free });
if(~nm3Receiver.notNil, { ~nm3Receiver.free });
if(~nm3Refresh.notNil, { ~nm3Refresh.stop });

~nm3Window = nil;
~nm3Group = nil;
~nm3Receiver = nil;
~nm3Refresh = nil;
~nm3Map = nil;
~nm3Info = nil;
~nm3Status = nil;
~nm3Selected = nil;
~nm3SelectedIDs = List.new;
~nm3MultiSelect = false;
~nm3VoicesWindow = nil;
~nm3VoiceSummary = nil;
~nm3SeqWindow = nil;
~nm3PathWindow = nil;
~nm3PathStatus = nil;
~nm3PathHistoryLabel = nil;
~nm3PathHolding = false;
~nm3PathRoutine = nil;
~nm3PathRunning = false;
~nm3PathFrames = List.new; // up to 5 whole-voicing XY snapshots, voice-id keyed
~nm3PathLength = 5;
~nm3PathSeconds = 12;
~nm3PathCurve = 0.72; // tangent smoothing for rounded voice paths
~nm3PathSway = 0.12; // orbit-like side displacement, never changes MIDI anchor
~nm3PathStepAt = nil;
~nm3PathLastUI = 0;
~nm3PathRecording = true;
~nm3PathIndex = 0;
~nm3PathShow = true;
~nm3PathFrameTime = nil;
~nm3SeqRoutine = nil;
~nm3SeqRunning = false;
~nm3SeqIndex = 0;
~nm3SeqSeconds = 45;
~nm3SeqSteps = List.new;
~nm3SeqStatus = nil;
~nm3SeqCountdown = nil;
~nm3SeqProgress = nil;
~nm3SeqStepAt = nil;
~nm3SeqText = "C minor, F minor, Ab major, G major";
~nm3SeqSpawn = false;  // optional chord-triggered layers
~nm3SeqExact = true;   // lock to selected notes when sequencing
~nm3SeqVoicing = 0;    // 0 balanced, 1 wide, 2 close, 3 legacy nearest
~nm3SeqRootMenus = List.new;
~nm3SeqKindMenus = List.new;
~nm3SeqDropdownSteps = [(root: 0, kind: \minor), (root: 5, kind: \minor), (root: 8, kind: \major), (root: 7, kind: \major), (root: 2, kind: \minor), (root: 9, kind: \minor)];
// The stable 4.2 SynthDef is deliberately NOT modified.
// Extended attacks use its existing voiceGain / voiceLag parameters.
~nm3Attack = 2;
// Pitch-dependent loudness compensation, default ON.
~nm3HighSoftOn = true;
~nm3HighSoftAmount = 0.40; // attenuation above C4, reaches 40% at F#6

~nm3WaveWindow = nil;
// Only NEW clusters use the selected texture. Index 0 keeps the proven 4.2 SynthDef.
~nm3Wave = (mode: 0, motion: 0.15, rate: 0.08, detune: 0.004, fm: 0.9);

~nm3OrbitWindow = nil;
~nm3OrbitRoutine = nil;
~nm3OrbitEnabled = false;
~nm3OrbitTime = 0.0;
~nm3Orbit = (rate: 0.025, coupling: 1.2, pan: 0.3,
    pitch: 0.7, filter: 0.3, permeability: 0.65, tick: 0.12);
~nm3FrozenPitch = false;
~nm3RootMenu = nil;
~nm3Clusters = List.new;
~nm3Data = IdentityDictionary.new;
~nm3MaxClusters = 8;
~nm3VoiceID = 0;
~nm3ClusterID = 0;
~nm3Glide = 1;
~nm3Motion = 1;
~nm3Brightness = 1;
~nm3YPitchAssist = true;
~nm3RootBehavior = \transpose; // transpose, preset, hold
~nm3ChordKind = \minor;
~nm3AmbientWindow = nil;
~nm3ModWindow = nil;
~nm3Mod = (pwmDepth: 0, pwmRate: 0.08, vibCents: 0, vibRate: 0.12,
    filterDepth: 0, filterRate: 0.06, tremDepth: 0, tremRate: 0.08,
    ringMix: 0, ringFreq: 75, lag: 6);
~nm3Ambient = (release: nil, breathDepth: 0, breathRate: 0.012,
    spectralDepth: 0, spectralRate: 0.008, lag: 8);
~nm3GravityRoot = 0;
~nm3GravityScale = [0, 3, 5, 7, 10];
~nm3GravityWeight = 0.65; // 0 = free glide, 1 = target pitch
~nm3GravitySpeed = 0.45; // 0 = slow, 1 = fast
~nm3GravityActive = false;
~nm3GravityButton = nil;
~nm3ShuffleCount = 0;
~nm3Targets = List.new;
~nm3SteerSensitivity = 1.0; // relative Y gesture multiplier; 1 = true graph scale
~nm3SteerReturn = true; // return to gravity after mouse release
~nm3SnapDrag = false; // expressive by default; exact snap remains optional
~nm3MapTool = \drag; // drag, placeOne, placeCluster
~nm3TargetStrip = 0; // note selection now uses dedicated buttons outside map
~nm3TargetButtons = IdentityDictionary.new;
~nm3TiltEnabled = false;
~nm3TiltIntensity = 0.4;
~nm3TiltX = 0;
~nm3TiltY = 0;
~nm3TiltButton = nil;
~nm3TiltLabel = nil;
~nm3Visual = IdentityDictionary.new;
~nm3ClickRipples = List.new; // visual-only click echoes, no audio controls
~nm3PitchInspector = nil;
~nm3DragStart = nil;
~nm3DragMode = \voice; // \voice or \cluster
~nm3DragMembers = List.new;
~nm3PitchRange = 16; // user-adjustable nominal pitch range
~nm3XMap = \pan; // pan, brightness, pulse, level
~nm3YMap = \pitch; // pitch, brightness, pulse, level
~nm3MasterPan = 0; // supplementary pan offset even if X is remapped
~nm3MapDepth = 0.55; // alternate axis mapping depth
~nm3XYWindow = nil;
~nm3SoundWindow = nil;
~nm3Live = (width: 0, air: 0, tone: 1, level: 1, speed: 5);
~nm3XLabel = nil;
~nm3YLabel = nil;
~nm3AttractGain = 0.42;
~nm3SelectionText = nil;
~nm3Names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
~nm3LastSnapshot = "Launch a cluster, then freeze or press SNAPSHOT.";
~nm3P = (voices: 8, spread: 0.85, ratio: 1.3, glideTime: 60,
    drift: 0.12, filterTime: 120, filterEnd: 500, filterShape: 1,
    release: 15, amp: 0.012, stagger: 2,
    pulseWidth: 0.42, noiseAir: 0.0, resonance: 1.0);

// SOUND ENGINE
SynthDef(\nm3Voice, {
    |out=0, gate=1, freq=300, ratio=1.3, direction=1,
    glideTime=60, glideRun=1, pan=0, drift=0.12,
    driftRate=0.01, driftPhase=0, motionRun=1,
    pitchOffset=0, gravityTarget=60, gravityMix=0,
    filterTime=120, filterEnd=500, filterShape=1,
    brightness=1, release=15, amp=0.012, voiceID=0,
    gravityTime=4, steerTime=1.6,
    steerTarget=60, steerMix=0, tiltX=0, tiltY=0, tiltAmount=0,
    pulseWidth=0.42, noiseAir=0, resonance=1,
    masterPan=0, xyBright=1, xyLevel=1,
    voiceGain=1, voiceTone=1, voiceWidth=0, voiceLag=5,
    liveWidth=0, liveAir=0, liveTone=1, liveLevel=1, liveLag=5,
    breathDepth=0, breathRate=0.012, spectralDepth=0,
    spectralRate=0.008, ambientLag=8,
    pwmDepth=0, pwmRate=0.08, vibCents=0, vibRate=0.12,
    modFilterDepth=0, modFilterRate=0.06,
    tremDepth=0, tremRate=0.08,
    ringMix=0, ringFreq=75, modLag=6, highSoftAmount=0.40|

    var pitchClock, motionClock, progress, rawFreq, pitch;
    var position, cutoff, filterProgress, shift, env, sig;
    var boardX, boardY, boardCorner, spectralBreath, amplitudeBreath;
    var freeMidi, gMix, pulseMod, freqMod, filterMod, tremMod, ringAmt, modTime;
    var highSoftGain;

    pitchClock = Sweep.kr(0, Lag.kr(glideRun, 0.2));
    motionClock = Sweep.kr(0, Lag.kr(motionRun, 0.2));
    progress = (pitchClock / glideTime.max(0.01)).clip(0, 1);
    rawFreq = freq * (ratio ** (direction * progress));
    // Tilt contributes to the independent glissando BEFORE gravity.
    // At strength 1.0 the selected note is an absolute anchor.
    // A manual drag temporarily overrides that anchor; on mouse-up
    // the drag target is reassigned, then the override fades away.
    boardX = Lag2.kr(tiltX, 1.7) * Lag.kr(tiltAmount, 0.6);
    boardY = Lag2.kr(tiltY, 1.7) * Lag.kr(tiltAmount, 0.6);
    boardCorner = boardX.abs * boardY.abs;
    freeMidi = rawFreq.cpsmidi
        + Lag.kr(pitchOffset, steerTime.max(0.1))
        + (boardY * Rand(0.9, 1.1) * 4);
    gMix = Lag.kr(gravityMix, gravityTime.max(0.08));
    shift = freeMidi + ((Lag.kr(gravityTarget, gravityTime.max(0.08)) - freeMidi) * gMix);
    shift = shift + ((Lag.kr(steerTarget, 0.6) - shift) * Lag.kr(steerMix, 0.6));
    modTime = modLag.max(0.08);
    // Optional vibrato: at depth zero pitch remains exactly on gravity lines.
    freqMod = SinOsc.kr(vibRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(vibCents, modTime) / 100;
    pitch = (shift + freqMod).midicps;

    position = (Lag.kr(pan, 0.35) + Lag.kr(masterPan, 0.5) +
        ((motionClock * driftRate * 2pi + driftPhase).sin * drift)
        + (boardX * Rand(0.9, 1.1) * 0.45)
    ).clip(-1, 1);

    filterProgress = (motionClock / filterTime.max(0.01)).clip(0, 1);
    filterProgress = filterProgress.pow(filterShape.max(0.1));
    cutoff = (12000 * ((filterEnd.max(50) / 12000) ** filterProgress)
        * Lag.kr(brightness, 1) * Lag.kr(xyBright, 0.6)
        * Lag.kr(liveTone, liveLag.max(0.05))
        * Lag.kr(voiceTone, voiceLag.max(0.05))
    ).clip(50, 18000);

    // Optional slow, independent ambient breathing. Zero depths are neutral.
    spectralBreath = 2 ** (SinOsc.kr(spectralRate.max(0.001), Rand(0, 2pi))
        * Lag.kr(spectralDepth, ambientLag.max(0.05)));
    cutoff = (cutoff * spectralBreath).clip(50, 18000);
    amplitudeBreath = 1 - (Lag.kr(breathDepth, ambientLag.max(0.05))
        * (0.5 - (SinOsc.kr(breathRate.max(0.001), Rand(0, 2pi)) * 0.5)));
    env = EnvGen.kr(Env.asr(2, 1, release), gate, doneAction: 2);
    // Raw original sound at neutral mod settings: Pulse -> LPF.
    // Independent low-frequency modulation is completely optional.
    pulseMod = SinOsc.kr(pwmRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(pwmDepth, modTime);
    filterMod = 2 ** (SinOsc.kr(modFilterRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(modFilterDepth, modTime));
    cutoff = (cutoff * filterMod).clip(50, 18000);
    sig = Pulse.ar(pitch.clip(20, 10000),
        (Lag.kr(pulseWidth, 0.25) + Lag.kr(liveWidth, liveLag.max(0.05))
         + Lag.kr(voiceWidth, voiceLag.max(0.05))
         + pulseMod).clip(0.08, 0.92));
    sig = sig + (PinkNoise.ar *
        (Lag.kr(noiseAir, 0.3) + Lag.kr(liveAir, liveLag.max(0.05))).clip(0, 0.7) * 0.12);
    sig = XFade2.ar(
        LPF.ar(sig, cutoff),
        RLPF.ar(sig, cutoff, Lag.kr(resonance, 0.3).clip(0.45, 1)),
        (1 - Lag.kr(resonance, 0.3).clip(0.45, 1)) * (2 / 0.55) - 1
    );
    // Tremolo and audio-rate ring modulation apply to ALL voices when
    // group controls change; at zero depth the raw pulse is unaltered.
    tremMod = 1 - (Lag.kr(tremDepth, modTime) *
        (0.5 - (SinOsc.kr(tremRate.max(0.003), Rand(0, 2pi)) * 0.5)));
    ringAmt = Lag.kr(ringMix, modTime).clip(0, 0.75);
    sig = sig * ((1 - ringAmt) + (SinOsc.ar(Lag.kr(ringFreq, 0.2).max(1)) * ringAmt));
    // Dynamically soften high notes, with a neutral/optional control.
    // Below MIDI 60 (C4): 1.0; above C4: gradual reduction.
    // At MIDI 90 (F#6) amount=0.40 => 60% of original level.
    highSoftGain = 1 - (Lag.kr(highSoftAmount, 0.8).clip(0, 0.8)
        * ((pitch.cpsmidi - 60) / 30).clip(0, 1));
    Out.ar(out, Pan2.ar(sig * env * amp * highSoftGain * tremMod * amplitudeBreath
        * Lag.kr(xyLevel, 0.5)
        * Lag.kr(liveLevel, liveLag.max(0.05))
        * Lag.kr(voiceGain, voiceLag.max(0.05)), position));

    // Current oscillator frequency (including vibrato), pan, cutoff and raw pitch
    SendReply.kr(Impulse.kr(4), '/nm3Pitch',
        [pitch, position, cutoff, voiceID, rawFreq]);
}).add;

// OPTIONAL TEXTURE ENGINE. The original \nm3Voice above is byte-for-byte unchanged.
SynthDef(\nm3TextureVoice, {
    |out=0, gate=1, freq=300, ratio=1.3, direction=1,
    glideTime=60, glideRun=1, pan=0, drift=0.12,
    driftRate=0.01, driftPhase=0, motionRun=1,
    pitchOffset=0, gravityTarget=60, gravityMix=0,
    filterTime=120, filterEnd=500, filterShape=1,
    brightness=1, release=15, amp=0.012, voiceID=0,
    gravityTime=4, steerTime=1.6,
    steerTarget=60, steerMix=0, tiltX=0, tiltY=0, tiltAmount=0,
    pulseWidth=0.42, noiseAir=0, resonance=1,
    masterPan=0, xyBright=1, xyLevel=1,
    voiceGain=1, voiceTone=1, voiceWidth=0, voiceLag=5,
    liveWidth=0, liveAir=0, liveTone=1, liveLevel=1, liveLag=5,
    breathDepth=0, breathRate=0.012, spectralDepth=0,
    spectralRate=0.008, ambientLag=8,
    pwmDepth=0, pwmRate=0.08, vibCents=0, vibRate=0.12,
    modFilterDepth=0, modFilterRate=0.06,
    tremDepth=0, tremRate=0.08,
    ringMix=0, ringFreq=75, modLag=6, highSoftAmount=0.40,
    waveMode=1, waveMotion=0.15, waveRate=0.08, waveDetune=0.004, waveFM=0.9|

    var pitchClock, motionClock, progress, rawFreq, pitch;
    var position, cutoff, filterProgress, shift, env, sig;
    var boardX, boardY, boardCorner, spectralBreath, amplitudeBreath;
    var freeMidi, gMix, pulseMod, freqMod, filterMod, tremMod, ringAmt, modTime;
    var highSoftGain;
    var waves, rate, motion, det, fmIndex, w, fmWave, triWave, sawWave, doubleSaw;

    pitchClock = Sweep.kr(0, Lag.kr(glideRun, 0.2));
    motionClock = Sweep.kr(0, Lag.kr(motionRun, 0.2));
    progress = (pitchClock / glideTime.max(0.01)).clip(0, 1);
    rawFreq = freq * (ratio ** (direction * progress));
    // Tilt contributes to the independent glissando BEFORE gravity.
    // At strength 1.0 the selected note is an absolute anchor.
    // A manual drag temporarily overrides that anchor; on mouse-up
    // the drag target is reassigned, then the override fades away.
    boardX = Lag2.kr(tiltX, 1.7) * Lag.kr(tiltAmount, 0.6);
    boardY = Lag2.kr(tiltY, 1.7) * Lag.kr(tiltAmount, 0.6);
    boardCorner = boardX.abs * boardY.abs;
    freeMidi = rawFreq.cpsmidi
        + Lag.kr(pitchOffset, steerTime.max(0.1))
        + (boardY * Rand(0.9, 1.1) * 4);
    gMix = Lag.kr(gravityMix, gravityTime.max(0.08));
    shift = freeMidi + ((Lag.kr(gravityTarget, gravityTime.max(0.08)) - freeMidi) * gMix);
    shift = shift + ((Lag.kr(steerTarget, 0.6) - shift) * Lag.kr(steerMix, 0.6));
    modTime = modLag.max(0.08);
    // Optional vibrato: at depth zero pitch remains exactly on gravity lines.
    freqMod = SinOsc.kr(vibRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(vibCents, modTime) / 100;
    pitch = (shift + freqMod).midicps;

    position = (Lag.kr(pan, 0.35) + Lag.kr(masterPan, 0.5) +
        ((motionClock * driftRate * 2pi + driftPhase).sin * drift)
        + (boardX * Rand(0.9, 1.1) * 0.45)
    ).clip(-1, 1);

    filterProgress = (motionClock / filterTime.max(0.01)).clip(0, 1);
    filterProgress = filterProgress.pow(filterShape.max(0.1));
    cutoff = (12000 * ((filterEnd.max(50) / 12000) ** filterProgress)
        * Lag.kr(brightness, 1) * Lag.kr(xyBright, 0.6)
        * Lag.kr(liveTone, liveLag.max(0.05))
        * Lag.kr(voiceTone, voiceLag.max(0.05))
    ).clip(50, 18000);

    // Optional slow, independent ambient breathing. Zero depths are neutral.
    spectralBreath = 2 ** (SinOsc.kr(spectralRate.max(0.001), Rand(0, 2pi))
        * Lag.kr(spectralDepth, ambientLag.max(0.05)));
    cutoff = (cutoff * spectralBreath).clip(50, 18000);
    amplitudeBreath = 1 - (Lag.kr(breathDepth, ambientLag.max(0.05))
        * (0.5 - (SinOsc.kr(breathRate.max(0.001), Rand(0, 2pi)) * 0.5)));
    env = EnvGen.kr(Env.asr(2, 1, release), gate, doneAction: 2);
    // Raw original sound at neutral mod settings: Pulse -> LPF.
    // Independent low-frequency modulation is completely optional.
    pulseMod = SinOsc.kr(pwmRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(pwmDepth, modTime);
    filterMod = 2 ** (SinOsc.kr(modFilterRate.max(0.003), Rand(0, 2pi))
        * Lag.kr(modFilterDepth, modTime));
    cutoff = (cutoff * filterMod).clip(50, 18000);
    // Alternative oscillator bank is completely separate from the known-good Pulse SynthDef.
    // Rates/depths are latched per new cluster, while global live effects still apply.
    rate = waveRate.max(0.005);
    motion = waveMotion.clip(0, 0.8);
    det = waveDetune.clip(0, 0.03);
    fmIndex = waveFM.clip(0, 5);
    w = (Lag.kr(pulseWidth, 0.25) + Lag.kr(liveWidth, liveLag.max(0.05))
         + Lag.kr(voiceWidth, voiceLag.max(0.05)) + pulseMod
         + (SinOsc.kr(rate, Rand(0, 2pi)) * motion * 0.4)).clip(0.08, 0.92);
    sawWave = Saw.ar(pitch.clip(20, 10000));
    doubleSaw = (Saw.ar((pitch * (1 + det)).clip(20, 10000))
        + Saw.ar((pitch * (1 - det)).clip(20, 10000))) * 0.5;
    fmWave = SinOsc.ar((pitch + (SinOsc.ar((pitch * 1.618).clip(20, 14000))
        * pitch * (fmIndex * (0.2 + (0.8 * SinOsc.kr(rate * 0.7, Rand(0, 2pi)).range(0, 1)))))).clip(20, 14000));
    triWave = LFTri.ar((pitch * (1 + (SinOsc.kr(rate, Rand(0, 2pi)) * det))).clip(20, 10000));
    waves = [Pulse.ar(pitch.clip(20, 10000), w),
        sawWave, doubleSaw, fmWave, triWave];
    sig = Select.ar(waveMode.clip(0, 4), waves);
    sig = sig + (PinkNoise.ar *
        (Lag.kr(noiseAir, 0.3) + Lag.kr(liveAir, liveLag.max(0.05))).clip(0, 0.7) * 0.12);
    sig = XFade2.ar(
        LPF.ar(sig, cutoff),
        RLPF.ar(sig, cutoff, Lag.kr(resonance, 0.3).clip(0.45, 1)),
        (1 - Lag.kr(resonance, 0.3).clip(0.45, 1)) * (2 / 0.55) - 1
    );
    // Tremolo and audio-rate ring modulation apply to ALL voices when
    // group controls change; at zero depth the raw pulse is unaltered.
    tremMod = 1 - (Lag.kr(tremDepth, modTime) *
        (0.5 - (SinOsc.kr(tremRate.max(0.003), Rand(0, 2pi)) * 0.5)));
    ringAmt = Lag.kr(ringMix, modTime).clip(0, 0.75);
    sig = sig * ((1 - ringAmt) + (SinOsc.ar(Lag.kr(ringFreq, 0.2).max(1)) * ringAmt));
    // Dynamically soften high notes, with a neutral/optional control.
    // Below MIDI 60 (C4): 1.0; above C4: gradual reduction.
    // At MIDI 90 (F#6) amount=0.40 => 60% of original level.
    highSoftGain = 1 - (Lag.kr(highSoftAmount, 0.8).clip(0, 0.8)
        * ((pitch.cpsmidi - 60) / 30).clip(0, 1));
    Out.ar(out, Pan2.ar(sig * env * amp * highSoftGain * tremMod * amplitudeBreath
        * Lag.kr(xyLevel, 0.5)
        * Lag.kr(liveLevel, liveLag.max(0.05))
        * Lag.kr(voiceGain, voiceLag.max(0.05)), position));

    // Current oscillator frequency (including vibrato), pan, cutoff and raw pitch
    SendReply.kr(Impulse.kr(4), '/nm3Pitch',
        [pitch, position, cutoff, voiceID, rawFreq]);
}).add;


// HELPERS
~nm3FindEntry = { |id|
    ~nm3Entries.value.detect { |e| e[\id] == id };
};
~nm3SelectionStatus = {
    var msg;
    msg = if(~nm3Selected.notNil,
        { "SELECTED: voice " ++ ~nm3Selected[\id] ++ " / cluster " ++ ~nm3Selected[\cluster] },
        { "SELECTED: none (click a dot)" });
    msg = msg ++ "  |  Selected: " ++ ~nm3SelectedIDs.size;
    { 
        if(~nm3SelectionText.notNil, { ~nm3SelectionText.string_(msg) });
        if(~nm3VoiceSummary.notNil, {
            ~nm3VoiceSummary.string_("Selected voices: " ++ ~nm3SelectedIDs.asArray.asString);
        });
    }.defer;
};
~nm3Entries = {
    var result = List.new;
    ~nm3Clusters.do { |cl| cl[\voices].do { |e| result.add(e) } };
    result.asArray;
};
~nm3Note = { |hz|
    var midi, rounded, cents, sign;
    midi = hz.max(1).cpsmidi;
    rounded = midi.round.asInteger;
    cents = ((midi - rounded) * 100).round(0.1);
    sign = if(cents >= 0, { "+" }, { "" });
    ~nm3Names.wrapAt(rounded) ++ (rounded.div(12) - 1).asString
        ++ " " ++ sign ++ cents.asString ++ "c";
};
~nm3Update = {
    var line;
    line = "Clusters " ++ ~nm3Clusters.size ++ "/8   Glide "
        ++ ~nm3Glide.round(0.01) ++ "   Motion " ++ ~nm3Motion.round(0.01);
    { if(~nm3Status.notNil, { ~nm3Status.string_(line) }) }.defer;
};
~nm3Write = { |str|
    str.postln;
    ~nm3LastSnapshot = str;
    {
        if(~nm3Info.notNil, {
            ~nm3Info.background_(Color(0.04, 0.06, 0.09));
            ~nm3Info.stringColor_(Color.white);
            ~nm3Info.string_(str);
            ~nm3Info.stringColor_(Color.white);
        });
    }.defer;
};

// GLOBAL CONTROLS
~nm3SetGlide = { |value=1|
    ~nm3Glide = value.max(0);
    // Reapply independent speed multipliers after a global change.
    ~nm3Entries.value.do { |e|
        e[\synth].set(\glideRun, ~nm3Glide * (e[\glideScale] ? 1));
    };
    ~nm3Update.value;
};
~nm3SetMotion = { |value=1|
    ~nm3Motion = value.max(0);
    ~nm3Entries.value.do { |e|
        e[\synth].set(\motionRun, ~nm3Motion * (e[\motionScale] ? 1));
    };
    if(~nm3ApplyGravity.notNil, { ~nm3ApplyGravity.value });
    if((~nm3Motion == 0) and: { ~nm3OrbitEnabled }, {
        ~nm3OrbitRestore.value;
    });
    ~nm3Update.value;
};
~nm3SetBrightness = { |value=1|
    ~nm3Brightness = value.clip(0.08, 1.5);
    if(~nm3Group.notNil, { ~nm3Group.set(\brightness, ~nm3Brightness) });
};

// Global live overlay: applies to every currently sounding synth in the group,
// including newly created voices and voices already in their release tails.
// The spawn settings are independent baseline parameters.
~nm3SetLive = { |key, value|
    var val, param;
    val = switch(key,
        \width, { value.clip(-0.18, 0.18) },
        \air, { value.clip(0, 0.25) },
        \tone, { value.clip(0.35, 1.8) },
        \level, { value.clip(0.4, 1.3) },
        \speed, { value.clip(0.08, 12) },
        { value }
    );
    ~nm3Live[key] = val;
    param = switch(key,
        \width, { \liveWidth },
        \air, { \liveAir },
        \tone, { \liveTone },
        \level, { \liveLevel },
        \speed, { \liveLag },
        { nil }
    );
    if(param.notNil and: { ~nm3Group.notNil }, {
        ~nm3Group.set(param, val);
    });
};
~nm3ResetLive = {
    ~nm3SetLive.value(\width, 0);
    ~nm3SetLive.value(\air, 0);
    ~nm3SetLive.value(\tone, 1);
    ~nm3SetLive.value(\level, 1);
};

// Global ambient controls work on every synth in the instrument group,
// including releasing voices. New voices inherit these settings at spawn.
~nm3SetAmbient = { |key, value|
    var parameter, bounded;
    bounded = switch(key,
        \release, { value.clip(1, 600) },
        \breathDepth, { value.clip(0, 0.65) },
        \breathRate, { value.clip(0.001, 0.2) },
        \spectralDepth, { value.clip(0, 1.8) },
        \spectralRate, { value.clip(0.001, 0.2) },
        \lag, { value.clip(0.05, 30) },
        { value }
    );
    ~nm3Ambient[key] = bounded;
    parameter = switch(key,
        \release, { \release },
        \breathDepth, { \breathDepth },
        \breathRate, { \breathRate },
        \spectralDepth, { \spectralDepth },
        \spectralRate, { \spectralRate },
        \lag, { \ambientLag },
        { nil }
    );
    if(parameter.notNil and: { ~nm3Group.notNil }, {
        ~nm3Group.set(parameter, bounded);
    });
};
~nm3ResetAmbient = {
    ~nm3SetAmbient.value(\breathDepth, 0);
    ~nm3SetAmbient.value(\spectralDepth, 0);
};

// MODULATION BUS: group-wide controls reach tracked and releasing synths.
// New voices inherit the values, preserving per-voice random LFO phases.
~nm3SetMod = { |key, value|
    var bounded, parameter;
    bounded = switch(key,
        \pwmDepth, { value.clip(0, 0.35) },
        \pwmRate, { value.clip(0.003, 8) },
        \vibCents, { value.clip(0, 55) },
        \vibRate, { value.clip(0.003, 8) },
        \filterDepth, { value.clip(0, 3) },
        \filterRate, { value.clip(0.003, 8) },
        \tremDepth, { value.clip(0, 0.95) },
        \tremRate, { value.clip(0.003, 10) },
        \ringMix, { value.clip(0, 0.75) },
        \ringFreq, { value.clip(15, 900) },
        \lag, { value.clip(0.08, 30) },
        { value }
    );
    ~nm3Mod[key] = bounded;
    parameter = switch(key,
        \filterDepth, { \modFilterDepth },
        \filterRate, { \modFilterRate },
        \lag, { \modLag },
        { key }
    );
    if(~nm3Group.notNil, { ~nm3Group.set(parameter, bounded) });
};
~nm3ResetMod = {
    [\pwmDepth, \vibCents, \filterDepth, \tremDepth, \ringMix].do { |k|
        ~nm3SetMod.value(k, 0);
    };
};

// Strength and speed are independent controls.
// Master pitch ownership: sequencer exact is a NON-DESTRUCTIVE overlay;
// Organic Motion can relax the effective blend without rewriting slider state.
~nm3EffectiveGravity = {
    var mix;
    mix = if(~nm3GravityActive, {
        if(~nm3SeqRunning and: { ~nm3SeqExact }, { 1.0 }, { ~nm3GravityWeight })
    }, { 0.0 });
    if(~nm3OrbitEnabled and: { ~nm3Motion > 0 }, {
        mix = mix * (1 - ~nm3Orbit[\permeability]);
    });
    mix.clip(0, 1);
};
~nm3ApplyGravity = {
    var mix;
    mix = ~nm3EffectiveGravity.value;
    ~nm3Entries.value.do { |e|
        e[\synth].set(\gravityMix,
            if(e[\manualHeld] == true, { 0 }, { mix }));
    };
};
~nm3SetGravityWeight = { |weight=0.65|
    ~nm3GravityWeight = weight.clip(0, 1);
    ~nm3ApplyGravity.value;
};
~nm3SetGravitySpeed = { |speed=0.45|
    var seconds;
    ~nm3GravitySpeed = speed.clip(0, 1);
    seconds = ~nm3GravitySpeed.linexp(0, 1, 20, 0.3);
    ~nm3Entries.value.do { |e|
        e[\synth].set(\gravityTime, seconds);
    };
};

// INDIVIDUAL VOICE RELEASE - remove record from tracked cluster.
// The sound continues through its own envelope; the other voices are untouched.
~nm3ReleaseVoice = { |id|
    var entry, owner;
    entry = ~nm3FindEntry.value(id);
    if(entry.notNil, {
        owner = ~nm3Clusters.detect { |cl|
            cl[\number] == entry[\cluster]
        };
        if(owner.notNil, {
            owner[\voices] = owner[\voices].reject { |e|
                e[\id] == id
            };
            if(owner[\voices].isEmpty, { ~nm3Clusters.remove(owner) });
        });
        entry[\synth].set(\gate, 0);
        ~nm3Data.removeAt(id);
        ~nm3Visual.removeAt(id);
        ~nm3SelectedIDs.remove(id);
        if(~nm3Selected === entry, { ~nm3Selected = nil });
        ~nm3DragMembers = List.new;
        ~nm3DragStart = nil;
        ~nm3Update.value;
        ~nm3SelectionStatus.value;
        ("Releasing voice " ++ id).postln;
    }, { "No tracked voice with that ID.".postln });
};
~nm3ReleaseSelected = {
    var ids;
    ids = ~nm3SelectedIDs.asArray.copy;
    if(ids.isEmpty and: { ~nm3Selected.notNil }, {
        ids = [~nm3Selected[\id]];
    });
    if(ids.notEmpty, {
        ids.do { |id| ~nm3ReleaseVoice.value(id) };
        ~nm3SelectedIDs.clear;
        ~nm3SelectionStatus.value;
    }, { "Select one or more dots first.".postln });
};
~nm3ReleaseRandom = {
    var entries;
    entries = ~nm3Entries.value;
    if(entries.notEmpty, {
        ~nm3ReleaseVoice.value(entries.choose[\id]);
    });
};
~nm3ReleaseSparse = {
    // Thin the current sound by releasing one random voice from each cluster.
    var ids;
    ids = ~nm3Clusters.collect { |cl| cl[\voices].choose[\id] };
    ids.do { |id| ~nm3ReleaseVoice.value(id) };
};

// Additional independent stereo-center control (works with every XY map).
~nm3SetMasterPan = { |value=0|
    ~nm3MasterPan = value.clip(-1, 1);
    if(~nm3Group.notNil, { ~nm3Group.set(\masterPan, ~nm3MasterPan) });
};

// Soft timbre mutation for a live performance transition.
~nm3MorphTimbre = {
    // Restrained pulse-width mutation: keeps the original raw sound.
    ~nm3Entries.value.do { |e|
        e[\synth].set(\pulseWidth, rrand(0.25, 0.65));
    };
    "Pulse widths gently varied; raw LPF sound retained.".postln;
};

// RELEASE MANAGEMENT
~nm3ReleaseCluster = { |cl, stagger=2|
    // Untrack immediately: reports from releasing tails must not create dots.
    cl[\voices].do { |e|
        ~nm3Data.removeAt(e[\id]);
        ~nm3Visual.removeAt(e[\id]);
        ~nm3SelectedIDs.remove(e[\id]);
        if(~nm3Selected === e, { ~nm3Selected = nil });
    };
    ~nm3SelectionStatus.value;
    Routine({
        cl[\voices].scramble.do { |e|
            e[\synth].set(\gate, 0);
            stagger.max(0).wait;
        };
    }).play(SystemClock);
};
~nm3ReleaseLast = { |stagger=2|
    if(~nm3Clusters.notEmpty, {
        ~nm3ReleaseCluster.value(~nm3Clusters.removeAt(~nm3Clusters.size - 1), stagger);
        ~nm3Update.value;
    });
};
~nm3ReleaseOldest = { |stagger=2|
    if(~nm3Clusters.notEmpty, {
        ~nm3ReleaseCluster.value(~nm3Clusters.removeAt(0), stagger);
        ~nm3Update.value;
    });
};
~nm3ReleaseAll = { |stagger=2, gap=5|
    var old = ~nm3Clusters.copy;
    ~nm3Clusters.clear;
    ~nm3Update.value;
    Routine({
        old.do { |cl|
            ~nm3ReleaseCluster.value(cl, stagger);
            gap.max(0.01).wait;
        };
    }).play(SystemClock);
};
~nm3Stop = {
    if(~nm3SeqRunning, { ~nm3SeqStop.value });
    if(~nm3Group.notNil, { ~nm3Group.freeAll });
    ~nm3Clusters.clear;
    ~nm3Data.clear;
    ~nm3Visual.clear;
    ~nm3SelectedIDs.clear;
    ~nm3Selected = nil;
    ~nm3SelectedIDs.clear;
    ~nm3DragMembers.clear;
    ~nm3Update.value;
};

// GENERATOR - the 8-cluster limit counts unreleased clusters
~nm3Launch = { |voices=nil, placement=nil|
    var count, entries, cl;
    count = (voices ? ~nm3P[\voices]).asInteger.clip(1, 24);
    if(~nm3Group.notNil, {
        if(~nm3Clusters.size >= ~nm3MaxClusters, { ~nm3ReleaseOldest.value(0) });
        ~nm3ClusterID = ~nm3ClusterID + 1;
        entries = Array.fill(count, { |i|
            var id, basePan, direction, sy, startFreq, voiceArgs;
            ~nm3VoiceID = ~nm3VoiceID + 1;
            id = ~nm3VoiceID;
            // Even distribution plus bounded jitter; each cluster stays coherent.
            basePan = if(count > 1, {
                i.linlin(0, count - 1, ~nm3P[\spread].neg, ~nm3P[\spread]);
            }, { rrand(-0.3, 0.3) });
            basePan = (basePan + rrand(-0.10, 0.10)).clip(-0.95, 0.95);
            direction = if(i.even, { 1 }, { -1 });
            startFreq = rrand(180.0, 460.0);
            // Placement is supplied BEFORE Synth.new, not as a post-launch
            // correction. This avoids racing the glide/gravity/OSC system.
            if(placement.notNil, {
                var center, offset, centerPan;
                center = placement[\midi].clip(48, 90);
                centerPan = placement[\pan].clip(-0.95, 0.95);
                offset = if(count == 1, { 0 }, {
                    ((i - ((count - 1) / 2)) * (4.0 / count.max(1)))
                });
                startFreq = (center + offset).clip(48, 90).midicps;
                basePan = (centerPan + if(count == 1, { 0 }, {
                    ((i - ((count - 1) / 2)) * (0.42 / count.max(1)))
                })).clip(-0.95, 0.95);
            });
            voiceArgs = [
                \voiceID, id, \freq, startFreq,
                \gravityTarget, startFreq.cpsmidi,
                \ratio, if(placement.notNil, { 1.0 }, { ~nm3P[\ratio] }),
                \direction, if(placement.notNil, { 0 }, { direction }),
                \glideTime, ~nm3P[\glideTime] * rrand(0.85, 1.15),
                \glideRun, if(placement.notNil, { 0 }, { ~nm3Glide }),
                \pan, basePan,
                \drift, ~nm3P[\drift],
                \driftRate, rrand(0.005, 0.025),
                \driftPhase, if(i.even, { 0 }, { pi }),
                \motionRun, ~nm3Motion,
                \filterTime, ~nm3P[\filterTime],
                \filterEnd, ~nm3P[\filterEnd],
                \filterShape, ~nm3P[\filterShape],
                \brightness, ~nm3Brightness,
                \gravityTime, ~nm3GravitySpeed.linexp(0, 1, 20, 0.3),
                // Placement starts at its own pitch, regardless of prior gravity.
                // Revoice/shuffle/next chord will apply gravity later.
                \gravityMix, if(placement.notNil, { 0 }, {
                    ~nm3EffectiveGravity.value }),
                \steerTime, 1.6,
                \steerTarget, if(placement.notNil, {
                    startFreq.cpsmidi }, { 60 }),
                // Match the steer target to the base pitch at node creation.
                // A held placed note stays put even if later gravity ticks run;
                // explicit REVOICE or next sequencer chord releases this hold.
                // Direct placement needs NO steering override: rawFreq is already
                // the clicked frequency. A steering override at initialization
                // was a separate control path that could drag reports to C3.
                \steerMix, 0,
                \tiltX, 0, \tiltY, 0,
                \tiltAmount, if(placement.notNil, { 0 }, { ~nm3TiltIntensity }),
                \masterPan, ~nm3MasterPan,
                \pulseWidth, (~nm3P[\pulseWidth] + rrand(-0.035, 0.035)).clip(0.08, 0.92),
                \noiseAir, (~nm3P[\noiseAir] * rrand(0.85, 1.15)).clip(0, 0.5),
                \resonance, (~nm3P[\resonance] + rrand(-0.015, 0.015)).clip(0.45, 1),
                \liveWidth, ~nm3Live[\width],
                \liveAir, ~nm3Live[\air],
                \liveTone, ~nm3Live[\tone],
                \liveLevel, ~nm3Live[\level],
                \liveLag, ~nm3Live[\speed],
                \release, (~nm3Ambient[\release] ? ~nm3P[\release]),
                \amp, ~nm3P[\amp],
                \highSoftAmount, if(~nm3HighSoftOn, { ~nm3HighSoftAmount }, { 0 }),
                \breathDepth, ~nm3Ambient[\breathDepth],
                \breathRate, ~nm3Ambient[\breathRate],
                \spectralDepth, ~nm3Ambient[\spectralDepth],
                \spectralRate, ~nm3Ambient[\spectralRate],
                \ambientLag, ~nm3Ambient[\lag],
                \pwmDepth, ~nm3Mod[\pwmDepth],
                \pwmRate, ~nm3Mod[\pwmRate],
                \vibCents, ~nm3Mod[\vibCents],
                \vibRate, ~nm3Mod[\vibRate],
                \modFilterDepth, ~nm3Mod[\filterDepth],
                \modFilterRate, ~nm3Mod[\filterRate],
                \tremDepth, ~nm3Mod[\tremDepth],
                \tremRate, ~nm3Mod[\tremRate],
                \ringMix, ~nm3Mod[\ringMix],
                \ringFreq, ~nm3Mod[\ringFreq],
                \modLag, ~nm3Mod[\lag],
                // Long attack: start silent, ramp via existing voiceGain lag.
                // Short/default attack keeps the proven 4.2 envelope untouched.
                \voiceGain, if(~nm3Attack > 2.1, { 0 }, { 1 }),
                \voiceLag, (~nm3Attack / 2).clip(0.1, 60)
            ];
            if(~nm3Wave[\mode] != 0, {
                voiceArgs = voiceArgs ++ [\waveMode, ~nm3Wave[\mode],
                    \waveMotion, ~nm3Wave[\motion], \waveRate, ~nm3Wave[\rate],
                    \waveDetune, ~nm3Wave[\detune], \waveFM, ~nm3Wave[\fm]];
            });
            sy = Synth.tail(~nm3Group,
                if(~nm3Wave[\mode] == 0, { \nm3Voice }, { \nm3TextureVoice }),
                voiceArgs);
            if(~nm3Attack > 2.1, {
                var attackForVoice;
                attackForVoice = ~nm3Attack;
                // Synth controls already exist in 4.2: no new audio UGens.
                SystemClock.sched(0.08, {
                    sy.set(\voiceLag, (attackForVoice / 2).clip(0.1, 60),
                        \voiceGain, 1);
                    nil
                });
            });
            (id: id, synth: sy, cluster: ~nm3ClusterID,
                manualPan: basePan, manualPitch: 0, baseFreq: startFreq,
                gravityNote: if(placement.notNil, {
                    if(~nm3GravityActive and: { ~nm3Targets.notEmpty }, {
                        ~nm3Targets.asArray.minItem { |n|
                            (n - startFreq.cpsmidi).abs
                        }
                    }, { startFreq.cpsmidi });
                }, { nil }),
                manualHeld: placement.notNil,
                baseLocked: placement.notNil,
                manualNote: if(placement.notNil, { startFreq.cpsmidi }, { nil }),
                glideScale: 1.0, motionScale: 1.0, orbitClock: nil,
                voiceGain: 1, voiceTone: 1, voiceWidth: 0,
                boardX: 0, boardY: 0,
                xyBright: 1, xyLevel: 1, xyPulse: ~nm3P[\pulseWidth]);

        });
        cl = (number: ~nm3ClusterID, voices: entries);
        ~nm3Clusters.add(cl);
        ~nm3Update.value;
        cl;
    });
};

// SNAPSHOT + NEAREST 12-TONE SCALE FIT
~nm3Snapshot = {
    var lines = List.new, freqs = List.new, pcs, results;
    lines.add("CURRENT HARMONIC STATE");
    lines.add("------------------------------");
    ~nm3Clusters.do { |cl|
        lines.add("CLUSTER " ++ cl[\number]);
        cl[\voices].do { |e|
            var d = ~nm3Data[e[\id]];
            if(d.notNil, {
                lines.add("V" ++ e[\id] ++ "  " ++ d[\freq].round(0.01)
                    ++ " Hz  " ++ ~nm3Note.value(d[\freq])
                    ++ "  pan " ++ d[\pan].round(0.01));
                freqs.add(d[\freq]);
            });
        };
        lines.add("");
    };
    lines.add("Reported " ++ freqs.size ++ "/" ++ ~nm3Entries.value.size);
    if(freqs.notEmpty, {
        pcs = freqs.collect { |hz| hz.cpsmidi.round.asInteger % 12 };
        results = List.new;
        12.do { |root|
            [["major", [0,2,4,5,7,9,11]],
             ["minor", [0,2,3,5,7,8,10]]].do { |mode|
                var scale, matches;
                scale = mode[1].collect { |n| (n + root) % 12 };
                matches = pcs.count { |pc| scale.includes(pc) };
                results.add([~nm3Names[root] ++ " " ++ mode[0], matches]);
            };
        };
        results = results.sort { |a, b| a[1] > b[1] };
        lines.add("POSSIBLE SCALE FITS (not detected keys)");
        results.copyRange(0, 2).do { |r|
            lines.add(r[0] ++ "  " ++ ((r[1] / freqs.size) * 100).round(1) ++ "%");
        };
    });
    ~nm3Write.value(lines.asArray.join("\n"));
};
// Performance freeze: temporarily override output pitch using 4.2 steer controls.
// Unlike stopping glide alone, this also holds gravity-driven pitch.
~nm3HoldCurrentPitches = {
    // A moving memory path must never override an intentional Freeze.
    if(~nm3PathRunning, { ~nm3PathStop.value });
    ~nm3FrozenPitch = true;
    ~nm3Entries.value.do { |e|
        var report, hz;
        report = ~nm3Data[e[\id]];
        hz = if(report.notNil, { report[\freq] }, { e[\baseFreq] });
        if(hz.notNil and: { hz > 20 }, {
            e[\freezeNote] = hz.cpsmidi;
            e[\synth].set(\steerTarget, e[\freezeNote], \steerMix, 1);
        });
    };
};
~nm3Freeze = {
    ~nm3SetGlide.value(0);
    ~nm3HoldCurrentPitches.value;
    AppClock.sched(0.7, { ~nm3Snapshot.value; nil });
};
~nm3FreezeAll = {
    ~nm3SetGlide.value(0);
    ~nm3SetMotion.value(0);
    ~nm3HoldCurrentPitches.value;
    AppClock.sched(0.7, { ~nm3Snapshot.value; nil });
};
~nm3Resume = {
    ~nm3FrozenPitch = false;
    ~nm3Entries.value.do { |e|
        e[\freezeNote] = nil;
        if(e[\manualHeld] == true and: { e[\manualNote].notNil }, {
            if(e[\baseLocked] == true, {
                e[\synth].set(\steerMix, 0);
            }, {
                e[\synth].set(\steerTarget, e[\manualNote], \steerMix, 1);
            });
        }, {
            e[\synth].set(\steerMix, 0);
        });
    };
    ~nm3SetGlide.value(1);
};
~nm3ResumeAll = {
    ~nm3Resume.value;
    ~nm3SetMotion.value(1);
};

// HARMONIC GRAVITY: absolute, held target notes.
// The note strip selects exact MIDI notes, not pitch classes.
~nm3RefreshTargets = {
    var targets;
    targets = ~nm3Targets.asArray.sort;
    if(targets.isEmpty and: { ~nm3GravityActive }, {
        ~nm3GravityActive = false;
        ~nm3SetGravityWeight.value(~nm3GravityWeight);
        ~nm3UpdateGravityButton.value;
    });
    if(targets.notEmpty, {
        ~nm3Entries.value.do { |e|
            var d, anchor, target;
            // IMPORTANT: do not chase a moving, already gravitated pitch.
            // Retain its assigned note as long as that note is still enabled.
            d = ~nm3Data[e[\id]];
            anchor = if(d.notNil, { d[\raw].cpsmidi }, { e[\baseFreq].cpsmidi });
            target = if(e[\gravityNote].notNil and: {
                targets.includes(e[\gravityNote])
            }, {
                e[\gravityNote]
            }, {
                targets.minItem { |n| (n - anchor).abs }
            });
            e[\gravityNote] = target;
            e[\synth].set(\gravityTarget, target);
        };
    });
    {
        if(~nm3TargetButtons.notNil, {
            ~nm3TargetButtons.keysValuesDo { |note, button|
                button.value_(if(~nm3Targets.includes(note), { 1 }, { 0 }));
            };
        });
        if(~nm3Map.notNil, { ~nm3Map.refresh });
    }.defer;
};
// Explicit revoice command: choose a fresh nearest note from underlying glides.
~nm3Revoice = {
    ~nm3ReleaseManualHolds.value;
    ~nm3Entries.value.do { |e| e[\gravityNote] = nil };
    ~nm3RefreshTargets.value;
};
~nm3UpdateGravityButton = {
    {
        if(~nm3GravityButton.notNil, {
            ~nm3GravityButton.states_([[
                if(~nm3GravityActive, { "RESHUFFLE VOICING" }, { "GRAVITY ON" }),
                Color.white, Color(0.24, 0.32, 0.40)
            ]]);
        });
    }.defer;
};

// 4.17.1: Fix status-label String concatenation that aborted construction of panel controls.
// MOTION MEMORY: a small, deliberate 2-D composition recorder.
// Captures gravity reshuffles AND manual root+quality chord applications.
// Curved continuous travel during playback is calculated on AppClock and uses
// existing synth controls (pan, steerTarget, steerMix). No DSP modification.
~nm3PathNotice = { |message|
    { if(~nm3PathStatus.notNil, { ~nm3PathStatus.string_(message) }) }.defer;
    if(~nm3Map.notNil, { { ~nm3Map.refresh }.defer });
};
~nm3PathHold = {
    // Leave voices where the loop was stopped; next explicit chord or
    // reshuffle releases this temporary steering and returns to gravity.
    ~nm3Entries.value.do { |e|
        if(e[\pathSteered] == true, {
            e[\manualHeld] = true;
            e[\manualNote] = e[\pathMidi] ? e[\baseFreq].cpsmidi;
            e[\synth].set(\steerTarget, e[\manualNote], \steerMix, 1);
            e[\manualPan] = e[\pathPan] ? e[\manualPan];
            e[\synth].set(\pan, e[\manualPan]);
            e[\pathSteered] = false;
        });
    };
};
~nm3PathStop = {
    var wasRunning;
    wasRunning = ~nm3PathRunning;
    ~nm3PathRunning = false;
    if(~nm3PathRoutine.notNil, {
        ~nm3PathRoutine.stop;
        ~nm3PathRoutine = nil;
    });
    if(wasRunning, {
        ~nm3PathHold.value;
        ~nm3PathHolding = true;
    });
    ~nm3PathFrameTime = nil;
    ~nm3PathNotice.value("Motion stopped: positions held. Revoice to release.");
};
~nm3PathCapture = { |source="CAPTURE"|
    var frame, count;
    frame = (source: source, root: ~nm3GravityRoot,
        quality: ~nm3ChordKind, notes: IdentityDictionary.new);
    ~nm3Entries.value.do { |e|
        if(e[\gravityNote].notNil, {
            frame[\notes][e[\id]] = (
                note: e[\gravityNote],
                pan: (e[\manualPan] ? 0).clip(-0.95, 0.95)
            );
        });
    };
    count = frame[\notes].size;
    if(count > 0, {
        ~nm3PathFrames.add(frame);
        while({ ~nm3PathFrames.size > ~nm3PathLength }, {
            ~nm3PathFrames.removeAt(0);
        });
        ~nm3PathNotice.value(~nm3PathFrames.size.asString ++ "/" ++ ~nm3PathLength.asString
            ++ " recorded | " ++ source ++ " | CLOSE + PLAY to drift");
        ~nm3PathHistoryUpdate.value;
    });
};
~nm3PathHistoryUpdate = {
    var summary;
    summary = if(~nm3PathFrames.isEmpty, { "No movement recorded yet" }, {
        ~nm3PathFrames.collect { |f| f[\source] }.join("   >   ")
    });
    { if(~nm3PathHistoryLabel.notNil, {
        ~nm3PathHistoryLabel.string_("MEMORY: " ++ summary)
    }) }.defer;
};
~nm3PathState = { |id, index|
    var frame;
    frame = ~nm3PathFrames.wrapAt(index);
    if(frame.notNil, { frame[\notes][id] }, { nil });
};
// Hermite spline with wraparound neighbors: tangent strength 0 -> soft
// ease-in/out, 1 -> rounded path through successive target positions.
~nm3PathSmooth = { |a, b, prev, next, t|
    var m1, m2, h00, h10, h01, h11;
    m1 = (b - prev) * 0.5 * ~nm3PathCurve;
    m2 = (next - a) * 0.5 * ~nm3PathCurve;
    h00 = (2 * (t ** 3)) - (3 * (t ** 2)) + 1;
    h10 = (t ** 3) - (2 * (t ** 2)) + t;
    h01 = (-2 * (t ** 3)) + (3 * (t ** 2));
    h11 = (t ** 3) - (t ** 2);
    (h00 * a) + (h10 * m1) + (h01 * b) + (h11 * m2);
};
// This is the SINGLE motion evaluator, shared by audio control and drawing.
// t=0..1 travels from frame index to index+1, then closes back to first.
~nm3PathPoint = { |id, index, t|
    var entry, s0, s1, s2, s3, a, b, c, d, midi, pan, arc;
    entry = ~nm3FindEntry.value(id);
    if(entry.isNil or: { ~nm3PathFrames.size < 2 }, { nil }, {
        s0 = ~nm3PathState.value(id, index - 1);
        s1 = ~nm3PathState.value(id, index);
        s2 = ~nm3PathState.value(id, index + 1);
        s3 = ~nm3PathState.value(id, index + 2);
        // Skip newly created voices not present in both adjacent frames.
        if(s1.isNil or: { s2.isNil }, { nil }, {
            a = s0 ? s1;
            b = s1;
            c = s2;
            d = s3 ? s2;
            t = t.clip(0, 1);
            midi = ~nm3PathSmooth.value(b[\note], c[\note],
                a[\note], d[\note], t).clip(48, 90);
            pan = ~nm3PathSmooth.value(b[\pan], c[\pan],
                a[\pan], d[\pan], t);
            // Gentle lobe changes direction every step and per voice.
            // Vanishes exactly at captured points; creates rounded paths.
            arc = (pi * t).sin * ~nm3PathSway *
                (if(((id + index) % 2) == 0, { 1 }, { -1 }));
            (note: midi, pan: (pan + arc).clip(-0.95, 0.95));
        });
    });
};
~nm3PathTick = {
    var elapsed, steps, index, phase, now;
    steps = ~nm3PathFrames.size;
    if(~nm3PathRunning and: { steps >= 2 }, {
        now = SystemClock.seconds;
        elapsed = (now - ~nm3PathStepAt).max(0);
        if(elapsed >= ~nm3PathSeconds, {
            index = (elapsed / ~nm3PathSeconds.max(0.2)).floor.asInteger;
            ~nm3PathIndex = (~nm3PathIndex + index) % steps;
            ~nm3PathStepAt = ~nm3PathStepAt + (index * ~nm3PathSeconds);
            elapsed = (now - ~nm3PathStepAt).max(0);
        });
        phase = (elapsed / ~nm3PathSeconds.max(0.2)).clip(0, 1);
        ~nm3Entries.value.do { |e|
            var p;
            p = ~nm3PathPoint.value(e[\id], ~nm3PathIndex, phase);
            if(p.notNil, {
                e[\pathSteered] = true;
                e[\pathMidi] = p[\note];
                e[\pathPan] = p[\pan];
                e[\manualHeld] = true; // sequencer/field cannot pull it away
                // Realtime steering takes priority over the gravity field;
                // release is explicit on Stop/Revoice/Chord/Shuffle.
                e[\synth].set(\steerTarget, p[\note], \steerMix, 1,
                    \gravityMix, 0, \pan, p[\pan]);
            });
        };
        if(now - ~nm3PathLastUI > 0.35, {
            ~nm3PathLastUI = now;
            ~nm3PathNotice.value("DRIFTING " ++ (~nm3PathIndex+1).asString ++ "/" ++ steps.asString
                ++ " -> " ++ ((~nm3PathIndex+1)%steps+1) ++ " | "
                ++ ((~nm3PathSeconds-elapsed).max(0)).round(0.1) ++ "s");
        });
        if(~nm3Map.notNil, { ~nm3Map.refresh });
    });
};
~nm3PathPlay = {
    if(~nm3PathFrames.size < 2, {
        ~nm3PathNotice.value("Capture at least 2 reshuffles/chords first");
    }, {
        if(~nm3SeqRunning, { ~nm3SeqStop.value });
        ~nm3PathStop.value;
        ~nm3PathHolding = false;
        ~nm3PathIndex = 0;
        ~nm3PathStepAt = SystemClock.seconds;
        ~nm3PathRunning = true;
        ~nm3PathTick.value;
        ~nm3PathRoutine = Routine({
            while({ ~nm3PathRunning }, {
                ~nm3PathTick.value;
                0.09.wait;
            });
        }).play(AppClock);
    });
};
~nm3RememberChord = { |kind|
    // ONLY human-operated chord-preset buttons call this; automatic sequencer
    // chords are never recorded into motion memory.
    if(~nm3PathRunning, { ~nm3PathStop.value });
    ~nm3ReleaseManualHolds.value;
    ~nm3ChooseChord.value(kind);
    ~nm3SeqDistribute.value; // clear, balanced voicing of each new chord
    if(~nm3PathRecording, {
        // Small, deterministic stereo variation between harmonic frames;
        // enough to create genuine XY curves without scrambling the stage.
        ~nm3Entries.value.do { |e|
            var offset;
            offset = ((e[\id] * 0.91) + (~nm3GravityRoot * 0.67)
                + (~nm3PathFrames.size * 1.13)).sin * 0.22;
            e[\manualPan] = ((e[\manualPan] ? 0) * 0.8 + offset)
                .clip(-0.85, 0.85);
            e[\synth].set(\pan, e[\manualPan]);
        };
        ~nm3PathCapture.value(~nm3Names[~nm3GravityRoot] ++ " " ++ kind.asString);
    });
};
~nm3OpenPath = {
    var w, white, aqua, secondsLabel, secondsSlider, curveLabel, swayLabel;
    if(~nm3PathWindow.notNil, { ~nm3PathWindow.front }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - MOTION MEMORY (4.17.1)", Rect(340, 150, 560, 532));
        ~nm3PathWindow = w;
        w.view.background_(Color(0.10, 0.13, 0.18));
        StaticText(w, Rect(18, 12, 525, 27))
            .string_("MOTION MEMORY / ROUND VOICE PATHS")
            .font_(Font("Helvetica", 16, true)).stringColor_(white);
        StaticText(w, Rect(18, 43, 525, 52))
            .string_("RESHUFFLE or choose root + chord quality to record a step.\nUp to 5 steps. CLOSE + PLAY curves through them and back to start.")
            .stringColor_(aqua);
        ~nm3PathStatus = StaticText(w, Rect(18, 101, 525, 28));
        ~nm3PathStatus.stringColor_(white)
            .string_(~nm3PathFrames.size.asString ++ " recorded steps");
        Button(w, Rect(18, 136, 168, 32))
            .states_([["CAPTURE CURRENT", white, Color(0.25, 0.34, 0.43)]])
            .action_({ ~nm3PathCapture.value("MANUAL") });
        Button(w, Rect(195, 136, 168, 32))
            .states_([["CLOSE + PLAY", white, Color(0.20, 0.46, 0.37)]])
            .action_({ ~nm3PathPlay.value });
        Button(w, Rect(372, 136, 170, 32))
            .states_([["STOP / HOLD", white, Color(0.46, 0.23, 0.24)]])
            .action_({ ~nm3PathStop.value });
        StaticText(w, Rect(18, 181, 168, 22))
            .string_("Seconds per transition").stringColor_(white);
        secondsSlider = Slider(w, Rect(196, 182, 250, 20));
        secondsSlider.value_(~nm3PathSeconds.linlin(1, 120, 0, 1));
        secondsLabel = StaticText(w, Rect(453, 179, 88, 25));
        secondsLabel.stringColor_(aqua)
            .string_(~nm3PathSeconds.round(0.1).asString ++ " s");
        secondsSlider.action_({ |sl|
            ~nm3PathSeconds = sl.value.linlin(0, 1, 1, 120);
            secondsLabel.string_(~nm3PathSeconds.round(0.1).asString ++ " s");
        });
        StaticText(w, Rect(18, 222, 168, 22))
            .string_("Curve / rounding").stringColor_(white);
        Slider(w, Rect(196, 223, 250, 20))
            .value_(~nm3PathCurve).action_({ |sl|
                ~nm3PathCurve = sl.value;
                curveLabel.string_(~nm3PathCurve.round(0.01).asString);
                if(~nm3Map.notNil, { ~nm3Map.refresh });
            });
        curveLabel = StaticText(w, Rect(453, 220, 88, 25));
        curveLabel.stringColor_(aqua).string_(~nm3PathCurve.round(0.01).asString);
        StaticText(w, Rect(18, 263, 168, 22))
            .string_("Orbit / sideways sway").stringColor_(white);
        Slider(w, Rect(196, 264, 250, 20))
            .value_(~nm3PathSway.linlin(0, 0.35, 0, 1))
            .action_({ |sl|
                ~nm3PathSway = sl.value.linlin(0, 1, 0, 0.35);
                swayLabel.string_(~nm3PathSway.round(0.01).asString);
                if(~nm3Map.notNil, { ~nm3Map.refresh });
            });
        swayLabel = StaticText(w, Rect(453, 261, 88, 25));
        swayLabel.stringColor_(aqua).string_(~nm3PathSway.round(0.01).asString);
        Button(w, Rect(18, 304, 250, 28))
            .states_([["SHOW TRAILS", white, Color(0.20, 0.46, 0.37)],
                ["HIDE TRAILS", white, Color(0.25, 0.34, 0.43)]])
            .value_(if(~nm3PathShow, { 0 }, { 1 }))
            .action_({ |b|
                ~nm3PathShow = b.value == 0;
                if(~nm3Map.notNil, { ~nm3Map.refresh });
            });
        Button(w, Rect(278, 304, 264, 28))
            .states_([["CLEAR MEMORY", white, Color(0.46, 0.23, 0.24)]])
            .action_({
                ~nm3PathStop.value;
                ~nm3PathFrames.clear;
                ~nm3PathIndex = 0;
                ~nm3PathHistoryUpdate.value;
                ~nm3PathNotice.value("Motion history cleared");
            });
        Button(w, Rect(18, 347, 315, 29))
            .states_([["AUTO-RECORD MAIN CHORDS: ON", white, Color(0.20,0.46,0.37)],
                ["AUTO-RECORD MAIN CHORDS: OFF", white, Color(0.25,0.34,0.43)]])
            .value_(if(~nm3PathRecording, { 0 }, { 1 }))
            .action_({ |b| ~nm3PathRecording = b.value == 0 });
        StaticText(w, Rect(18, 389, 525, 62))
            .string_("Main chord quality buttons commit a recorded step (root alone does not).\nLoop motion is independent of the random-chord sequencer. Freeze/STOP\nhold the current position; REVOICE returns to gravity.")
            .stringColor_(aqua);
        ~nm3PathHistoryLabel = StaticText(w, Rect(18, 453, 525, 60));
        ~nm3PathHistoryLabel.stringColor_(white);
        ~nm3PathHistoryUpdate.value;
        w.onClose_({ ~nm3PathWindow = nil; ~nm3PathStatus = nil;
            ~nm3PathHistoryLabel = nil });
        w.front;
    });
};

// Cycle different pitch-register allocations WITHOUT new nodes or changes
// to the audio engine. Sorted voices retain low/high order; repeated presses
// rotate target choices within the user's CURRENT set of enabled notes.
~nm3ShuffleVoicing = {
    var notes, entries, count, indices, shift, old, changed;
    if(~nm3PathRunning, { ~nm3PathStop.value });
    if(~nm3Targets.isEmpty, {
        ~nm3Write.value("Select gravity notes / load a chord first.");
    }, {
        entries = ~nm3Entries.value.sort { |a, b|
            var aa, bb;
            aa = a[\gravityNote] ? a[\baseFreq].cpsmidi;
            bb = b[\gravityNote] ? b[\baseFreq].cpsmidi;
            if(aa == bb, { a[\id] < b[\id] }, { aa < bb });
        };
        count = entries.size;
        notes = ~nm3Targets.asArray.sort.select { |n| (n >= 55) and: { n <= 83 } };
        if(notes.isEmpty, { notes = ~nm3Targets.asArray.sort });
        if(count > 0, {
            ~nm3ShuffleCount = ~nm3ShuffleCount + 1;
            // Alternate stepwise inversions and dispersed allocations;
            // wrap within available chord tones rather than hitting C3.
            shift = ~nm3ShuffleCount;
            changed = 0;
            ~nm3ReleaseManualHolds.value;
            entries.do { |e, i|
                var index, target;
                index = (((i + 0.5) * notes.size / count).floor + shift)
                    .asInteger % notes.size;
                target = notes[index];
                old = e[\gravityNote];
                if(old != target, { changed = changed + 1 });
                e[\gravityNote] = target;
                // Shuffle in 2D: each voicing gets a new, bounded stereo layout.
                // Persistent manualPan means the recorded path is truly spatial.
                e[\manualPan] = ((e[\manualPan] ? 0) * 0.45
                    + (((i * 1.618 + ~nm3ShuffleCount * 0.73).sin) * 0.48))
                    .clip(-0.88, 0.88);
                e[\synth].set(\gravityTarget, target, \pan, e[\manualPan]);
            };
            ~nm3GravityActive = true;
            ~nm3ApplyGravity.value;
            ~nm3UpdateGravityButton.value;
            ~nm3PathCapture.value("RESHUFFLE #" ++ ~nm3ShuffleCount);
            ~nm3Write.value("Voicing #" ++ ~nm3ShuffleCount ++ ": "
                ++ changed ++ " voices moved to current chord tones.");
        }, { ~nm3Write.value("Launch some voices before reshuffling.") });
    });
};
~nm3GravityOn = {
    if(~nm3GravityActive, {
        ~nm3ShuffleVoicing.value;
    }, {
        if(~nm3Targets.isEmpty, {
            ~nm3Write.value("Choose target notes in the right-hand matrix strip first.");
        }, {
            ~nm3GravityActive = true;
            ~nm3RefreshTargets.value;
            ~nm3SetGravityWeight.value(~nm3GravityWeight);
            ~nm3UpdateGravityButton.value;
            ~nm3Write.value("Gravity ON. Press again to RESHUFFLE the voicing.");
        });
    });
};
~nm3GravityOff = {
    if(~nm3PathRunning, { ~nm3PathStop.value });
    // An active sequencer would immediately reactivate gravity on its next step.
    if(~nm3SeqRunning, { ~nm3SeqStop.value });
    ~nm3GravityActive = false;
    ~nm3SetGravityWeight.value(~nm3GravityWeight);
    ~nm3UpdateGravityButton.value;
    ~nm3Write.value("Gravity OFF: independent glissandos restored.");
};
// Set a new root in one of three clear modes:
// TRANSPOSE preserves the pitch-class shape; PRESET loads chosen quality;
// HOLD changes only the root label and leaves targets unchanged.
~nm3SetRoot = { |root|
    var shift, old, updated;
    root = root.asInteger.clip(0, 11);
    shift = (root - ~nm3GravityRoot + 6) % 12 - 6;
    ~nm3GravityRoot = root;
    switch(~nm3RootBehavior,
        \transpose, {
            old = ~nm3Targets.asArray;
            if(old.notEmpty, {
                updated = old.collect { |n|
                    var nn;
                    nn = n + shift;
                    if(nn < 48, { nn = nn + 12 });
                    if(nn > 90, { nn = nn - 12 });
                    nn.clip(48, 90).asInteger;
                }.as(Set).asArray;
                // Keep each voice's current target relationship when possible.
                ~nm3Entries.value.do { |e|
                    if(e[\gravityNote].notNil, {
                        var nn;
                        nn = e[\gravityNote] + shift;
                        if(nn < 48, { nn = nn + 12 });
                        if(nn > 90, { nn = nn - 12 });
                        e[\gravityNote] = nn.clip(48, 90).asInteger;
                    });
                };
                ~nm3Targets = List.new;
                updated.do { |n| ~nm3Targets.add(n) };
                ~nm3RefreshTargets.value;
            }, { ~nm3ChooseChord.value(~nm3ChordKind) });
        },
        \preset, { ~nm3ChooseChord.value(~nm3ChordKind) },
        \hold, { nil }
    );
};
~nm3ChooseChord = { |kind=\minor|
    var intervals, midis;
    ~nm3ChordKind = kind;
    intervals = switch(kind,
        \major, { [0, 4, 7] },
        \minor, { [0, 3, 7] },
        \pentatonic, { [0, 3, 5, 7, 10] },
        \fifth, { [0, 7] },
        { [] }
    );
    midis = (48..90).select { |n|
        intervals.includes((n - ~nm3GravityRoot) % 12)
    };
    ~nm3Targets = List.new;
    midis.do { |n| ~nm3Targets.add(n) };
    ~nm3RefreshTargets.value;
};
~nm3ClearTargets = {
    ~nm3Targets.clear;
    ~nm3GravityOff.value;
    ~nm3RefreshTargets.value;
};
~nm3ResetSteering = {
    ~nm3Entries.value.do { |e|
        e[\manualPitch] = 0;
        e[\synth].set(\pitchOffset, 0);
    };
};
// New launches join the current gravity field.
~nm3OriginalLaunch = ~nm3Launch;
~nm3Launch = { |voices=nil, placement=nil|
    var cluster;
    cluster = ~nm3OriginalLaunch.value(voices, placement);
    // A random launch joins the harmonic field as before. Click-created
    // voices keep their exact initial pitch until REVOICE / next chord.
    if(cluster.notNil and: { ~nm3GravityActive } and: { placement.isNil }, {
        AppClock.sched(0.35, { ~nm3RefreshTargets.value; nil });
    });
    cluster;
};

// Map sanity checks use the same ascending-domain formula as click placement.
// The expected output is 90, 69, 48 for top / middle / bottom.
~nm3ClickMappingCheck = { |h=390|
    var top, mid, bottom;
    top = 18.linlin(18, h-18, 90, 48);
    mid = (h/2).linlin(18, h-18, 90, 48);
    bottom = (h-18).linlin(18, h-18, 90, 48);
    ("Click mapping check (top, middle, bottom): "
        ++ [top.round(0.01), mid.round(0.01), bottom.round(0.01)].asString).postln;
    if(((top-90).abs > 0.01) or: { (mid-69).abs > 0.01 }
        or: { (bottom-48).abs > 0.01 }, {
        "ERROR: click-pitch mapping check failed!".warn;
    });
};
~nm3ClickMappingCheck.value;

// A single click owns the oscillator's initial frequency, pan, and steer
// hold AT NODE CREATION; there are no delayed synth.set pitch corrections.
~nm3LaunchAt = { |voices, x, yy, width, height|
    var pan, midi;
    pan = x.clip(14, width - 14).linlin(14, width - 14, -1, 1);
    // CRITICAL FIX: SimpleNumber.linlin defaults to clip: \minmax.
    // Its INPUT bounds must be ascending.  The old reversed input range
    // (height-18, 18) caused every mouse Y to clip to an endpoint, yielding
    // MIDI 48 (C3) regardless of where the pointer was clicked.
    // Reverse OUTPUT bounds instead: near top -> 90; near bottom -> 48.
    midi = yy.clip(18, height - 18).linlin(18, height - 18, 90, 48);
    // Pen visual echoes use the original click location and automatically fade.
    ~nm3ClickRipples.add((x: x, y: yy, t: SystemClock.seconds, midi: midi));
    while({ ~nm3ClickRipples.size > 10 }, { ~nm3ClickRipples.removeAt(0) });
    ("Click launch: local x=" ++ x.round(0.1)
        ++ " y=" ++ yy.round(0.1)
        ++ " / map height=" ++ height.round(0.1)
        ++ " / REQUESTED MIDI=" ++ midi.round(0.1)
        ++ " / pan=" ++ pan.round(0.01)).postln;
    {
        var cl, launched;
        cl = ~nm3Launch.value(voices, (pan: pan, midi: midi));
        launched = if(cl.notNil, { cl[\voices].collect { |e| e[\id] } }, { [] });
        if(launched.notEmpty, {
            AppClock.sched(1.4, {
                var e, d;
                e = ~nm3FindEntry.value(launched.first);
                if(e.notNil, {
                    d = ~nm3Data[e[\id]];
                    if(d.notNil, {
                        ("Click pitch check: requested "
                            ++ e[\baseFreq].cpsmidi.round(0.1)
                            ++ " / sounding " ++ d[\freq].cpsmidi.round(0.1)
                            ++ " MIDI | raw base report "
                            ++ d[\raw].cpsmidi.round(0.1)).postln;
                        e[\synth].get(\freq, { |value|
                            ("Click synth /freq control (Hz): "
                                ++ value.round(0.01)).postln;
                        });
                    });
                });
                nil
            });
        });
    }.value;
};

// Release just the manual pitch holds, allowing gravity to reclaim voices.
~nm3ReleaseManualHolds = {
    // Explicit musician actions take priority over a held motion path.
    ~nm3PathHolding = false;
    ~nm3Entries.value.do { |e|
        if(e[\manualHeld] == true, {
            e[\manualHeld] = false;
            e[\manualNote] = nil;
            // Freeze owns pitch until Resume, even if the sequencer advances.
            if(~nm3FrozenPitch.not, { e[\synth].set(\steerMix, 0) });
        });
    };
    ~nm3ApplyGravity.value;
};

// PERSISTENT MOUSE ATTRACTOR - hover steers gently; release does NOT reset.
// Each voice accumulates a bounded offset toward the cursor. Organic drift
// continues underneath. Disable = stop following, keep the last offsets.
~nm3SetTilt = { |x=0, y=0|
    ~nm3TiltX = x.clip(-1, 1);
    ~nm3TiltY = y.clip(-1, 1);
    if(~nm3TiltEnabled, {
        ~nm3Entries.value.do { |e|
            var d, actualX, actualY, dx, dy;
            d = ~nm3Data[e[\id]];
            if(d.notNil, {
                actualX = d[\pan].clip(-1, 1);
                actualY = d[\freq].cpsmidi.linlin(48, 90, -1, 1).clip(-1, 1);
                dx = (~nm3TiltX - actualX).clip(-1, 1);
                dy = (~nm3TiltY - actualY).clip(-1, 1);
                e[\boardX] = (e[\boardX] + (dx * 0.035 * ~nm3AttractGain)).clip(-1, 1);
                e[\boardY] = (e[\boardY] + (dy * 0.035 * ~nm3AttractGain)).clip(-1, 1);
                e[\synth].set(\tiltX, e[\boardX], \tiltY, e[\boardY],
                    \tiltAmount, ~nm3TiltIntensity);
            });
        };
    });
};
~nm3SetTiltIntensity = { |amount=0.4|
    ~nm3TiltIntensity = amount.clip(0, 1);
    ~nm3Entries.value.do { |e|
        e[\synth].set(\tiltAmount, ~nm3TiltIntensity);
    };
};
~nm3ToggleTilt = {
    ~nm3TiltEnabled = ~nm3TiltEnabled.not;
    // Intentionally preserve previous offsets when switched off.
    {
        if(~nm3TiltButton.notNil, {
            ~nm3TiltButton.value_(if(~nm3TiltEnabled, { 1 }, { 0 }));
        });
        if(~nm3TiltLabel.notNil, {
            ~nm3TiltLabel.string_(if(~nm3TiltEnabled,
                { "ON: move pointer to attract" },
                { "OFF: positions are retained" }));
        });
    }.defer;
};

// Map names are always displayed next to the constellation.
~nm3MapName = { |symbol|
    switch(symbol,
        \pan, { "PAN" }, \pitch, { "PITCH" },
        \brightness, { "FILTER" }, \pulse, { "PULSE WIDTH" },
        \level, { "LEVEL" }, \panBright, { "PAN + FILTER" },
        \pitchBright, { "PITCH + FILTER" }, { symbol.asString }
    );
};
~nm3UpdateAxisLabels = {
    {
        if(~nm3XLabel.notNil, {
            ~nm3XLabel.string_("X DRAG controls " ++ ~nm3MapName.value(~nm3XMap)
                ++ "  |  dots show PAN: left -1 / center 0 / right +1");
        });
        if(~nm3YLabel.notNil, {
            ~nm3YLabel.string_("Y DRAG controls " ++ ~nm3MapName.value(~nm3YMap)
                ++ "  |  dots show PITCH: C3 to F#6");
        });
    }.defer;
};

// Small, independent XY routing window. Never clipped by the main interface.
~nm3OpenXY = {
    var w, xmenu, ymenu, white, aqua, xopts, yopts, depthText, panText;
    if(~nm3XYWindow.notNil, {
        ~nm3XYWindow.front;
    }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        xopts = [\pan, \brightness, \pulse, \level, \pitch, \panBright];
        yopts = [\pitch, \brightness, \pulse, \level, \pan, \pitchBright];
        w = Window("NOISEY - XY ROUTING", Rect(270, 140, 495, 370));
        ~nm3XYWindow = w;
        w.view.background_(Color(0.10, 0.14, 0.19));
        StaticText(w, Rect(18, 12, 450, 27))
            .string_("XY MAPPING / MODULATION")
            .font_(Font("Helvetica", 16, true)).stringColor_(white);
        StaticText(w, Rect(18, 54, 105, 22)).string_("X gesture")
            .stringColor_(white);
        xmenu = PopUpMenu(w, Rect(142, 52, 325, 26));
        xmenu.items_(["PAN", "FILTER", "PULSE WIDTH", "LEVEL", "PITCH", "PAN + FILTER"]);
        xmenu.value_(xopts.indexOf(~nm3XMap) ? 0);
        xmenu.action_({ |menu|
            ~nm3XMap = xopts[menu.value];
            ~nm3UpdateAxisLabels.value;
        });
        StaticText(w, Rect(18, 92, 105, 22)).string_("Y gesture")
            .stringColor_(white);
        ymenu = PopUpMenu(w, Rect(142, 90, 325, 26));
        ymenu.items_(["PITCH", "FILTER", "PULSE WIDTH", "LEVEL", "PAN", "PITCH + FILTER"]);
        ymenu.value_(yopts.indexOf(~nm3YMap) ? 0);
        ymenu.action_({ |menu|
            ~nm3YMap = yopts[menu.value];
            ~nm3UpdateAxisLabels.value;
        });
        StaticText(w, Rect(18, 134, 130, 22)).string_("Mapping depth")
            .stringColor_(white);
        depthText = StaticText(w, Rect(420, 134, 48, 22)).stringColor_(white);
        depthText.string_(~nm3MapDepth.round(0.01).asString);
        Slider(w, Rect(150, 135, 255, 19))
            .value_(~nm3MapDepth)
            .action_({ |sl|
                ~nm3MapDepth = sl.value;
                depthText.string_(sl.value.round(0.01).asString);
            });
        StaticText(w, Rect(18, 172, 130, 22)).string_("Global pan")
            .stringColor_(white);
        panText = StaticText(w, Rect(420, 172, 48, 22)).stringColor_(white);
        panText.string_(~nm3MasterPan.round(0.01).asString);
        Slider(w, Rect(150, 173, 255, 19))
            .value_(~nm3MasterPan.linlin(-1, 1, 0, 1))
            .action_({ |sl|
                ~nm3SetMasterPan.value(sl.value.linlin(0, 1, -1, 1));
                panText.string_(~nm3MasterPan.round(0.01).asString);
            });
        Button(w, Rect(18, 211, 449, 30))
            .states_([
                ["Y PITCH ASSIST OFF - timbre only", white, Color(0.28, 0.31, 0.39)],
                ["Y PITCH ASSIST ON - pitch + chosen mapping", white, Color(0.18, 0.48, 0.38)]
            ])
            .value_(if(~nm3YPitchAssist, { 1 }, { 0 }))
            .action_({ |b| ~nm3YPitchAssist = (b.value == 1) });
        StaticText(w, Rect(18, 254, 460, 95))
            .string_("CHANGING A MENU DOES NOT CHANGE SOUND.\n"
                ++ "Drag a dot (Voice / Whole Cluster) to apply the selected mapping.\n"
                ++ "SPAWN sliders = only future voices; LIVE TIMBRE = all voices.\n"
                ++ "Dots always show actual PAN (X) and PITCH (Y).")
            .stringColor_(white);
        w.onClose_({ ~nm3XYWindow = nil });
        w.front;
    });
};


// SPAWN TEXTURES: changes only the oscillator chosen by the NEXT launch.
// Existing voices and the proven Pulse SynthDef are never changed here.
~nm3OpenWave = {
    var w, white, aqua, names, menu, y, addSlider, label;
    if(~nm3WaveWindow.notNil, { ~nm3WaveWindow.front }, {
        white = Color.white;
        aqua = Color(0.44, 0.88, 0.96);
        names = ["ORIGINAL PULSE (stable)", "SAW - coarse strings",
            "DUAL SAW - drifting swarm", "FM SINE - glass / bells",
            "TRIANGLE - soft organ"];
        w = Window("NOISEY - SPAWN WAVEFORMS", Rect(295, 130, 540, 460));
        ~nm3WaveWindow = w;
        w.view.background_(Color(0.09, 0.12, 0.17));
        StaticText(w, Rect(18, 13, 500, 28))
            .string_("SPAWN TEXTURE / NEW CLUSTERS ONLY")
            .stringColor_(white).font_(Font("Helvetica", 16, true));
        StaticText(w, Rect(18, 48, 500, 53))
            .string_("Choose waveform, then LAUNCH CLUSTER in the main window.\n"
                ++ "Existing voices retain their oscillator. LIVE MODULATION affects all.")
            .stringColor_(white);
        menu = PopUpMenu(w, Rect(18, 108, 500, 32));
        menu.items_(names).value_(~nm3Wave[\mode]);
        menu.action_({ |m| ~nm3Wave[\mode] = m.value });
        y = 161;
        addSlider = { |key, title, low, high|
            var sl, valueText;
            StaticText(w, Rect(18, y, 180, 25))
                .string_(title).stringColor_(white);
            sl = Slider(w, Rect(205, y + 2, 230, 22));
            sl.value_(~nm3Wave[key].linlin(low, high, 0, 1));
            valueText = StaticText(w, Rect(444, y, 70, 25));
            valueText.stringColor_(white)
                .string_(~nm3Wave[key].round(0.001).asString);
            sl.action_({ |control|
                ~nm3Wave[key] = control.value.linlin(0, 1, low, high);
                valueText.string_(~nm3Wave[key].round(0.001).asString);
            });
            y = y + 42;
        };
        addSlider.value(\motion, "Wave motion amount", 0, 0.8);
        addSlider.value(\rate, "Wave modulation rate Hz", 0.005, 4);
        addSlider.value(\detune, "Saw/triangle detune", 0, 0.03);
        addSlider.value(\fm, "FM index (glass mode)", 0, 5);
        StaticText(w, Rect(18, 341, 500, 67))
            .string_("Saw: harmonically rich. Dual Saw: detuned moving layers.\n"
                ++ "FM Sine: metallic/bell-like. Triangle: softer partials.\n"
                ++ "Start at low volume: different waveforms have different loudness.")
            .stringColor_(white);
        Button(w, Rect(18, 414, 250, 30))
            .states_([["RESTORE ORIGINAL PULSE", white, Color(0.22, 0.32, 0.39)]])
            .action_({ ~nm3Wave[\mode] = 0; menu.value_(0) });
        w.onClose_({ ~nm3WaveWindow = nil });
        w.front;
    });
};

// Independent from the Voice Edit / Level / envelope controls.
// The gain reduction follows the current reported oscillator pitch on the server.
~nm3SetHighSoft = { |enabled=true, amount=0.40|
    ~nm3HighSoftOn = enabled;
    ~nm3HighSoftAmount = amount.clip(0, 0.8);
    ~nm3Entries.value.do { |e|
        e[\synth].set(\highSoftAmount,
            if(~nm3HighSoftOn, { ~nm3HighSoftAmount }, { 0 }));
    };
};

// SOUND PANEL: separate spawn baselines from the global live overlay.
// The main window's SOUND / TIMBRE sliders are SPAWN settings.
// Live controls below affect all currently sounding voices AND later launches.
~nm3OpenSound = {
    var w, white, cyan, y, addSlider, addLabel, softReadout;
    if(~nm3SoundWindow.notNil, {
        ~nm3SoundWindow.front;
    }, {
        white = Color.white;
        cyan = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - LIVE TIMBRE", Rect(270, 120, 510, 575));
        ~nm3SoundWindow = w;
        w.view.background_(Color(0.09, 0.12, 0.17));
        StaticText(w, Rect(18, 12, 470, 32))
            .string_("LIVE TIMBRE / ALL PLAYING VOICES")
            .stringColor_(white).font_(Font("Helvetica", 17, true));
        StaticText(w, Rect(18, 47, 475, 45))
            .string_("Spawn sound is set in the main panel.\nThese offsets affect active voices, release tails, and future voices.")
            .stringColor_(white);
        y = 104;
        addSlider = { |key, title, low, high|
            var lab, sl, readout;
            lab = StaticText(w, Rect(18, y, 175, 22));
            lab.string_(title).stringColor_(white);
            sl = Slider(w, Rect(190, y + 1, 210, 21));
            sl.background_(Color(0.2, 0.26, 0.34));
            sl.knobColor_(cyan);
            sl.value_(~nm3Live[key].linlin(low, high, 0, 1));
            readout = StaticText(w, Rect(410, y, 77, 22));
            readout.stringColor_(white);
            readout.string_(~nm3Live[key].round(0.01).asString);
            sl.action_({ |view|
                var v;
                v = view.value.linlin(0, 1, low, high);
                ~nm3SetLive.value(key, v);
                readout.string_(~nm3Live[key].round(0.01).asString);
            });
            y = y + 44;
        };
        addSlider.value(\width, "Pulse width offset", -0.18, 0.18);
        addSlider.value(\air, "Add noise / air", 0, 0.25);
        addSlider.value(\tone, "Filter tone multiplier", 0.35, 1.8);
        addSlider.value(\level, "Level multiplier", 0.4, 1.3);
        addSlider.value(\speed, "Transition seconds", 0.08, 12);
        StaticText(w, Rect(18, 332, 450, 25))
            .string_("HIGH-NOTE SOFTENING (pitch-aware gain)")
            .stringColor_(cyan).font_(Font("Helvetica", 12, true));
        Button(w, Rect(18, 363, 220, 31))
            .states_([["HIGH SOFTENING OFF", white, Color(0.37, 0.29, 0.27)],
                ["HIGH SOFTENING ON", white, Color(0.18, 0.43, 0.34)]])
            .value_(if(~nm3HighSoftOn, { 1 }, { 0 }))
            .action_({ |b| ~nm3SetHighSoft.value(b.value == 1, ~nm3HighSoftAmount) });
        StaticText(w, Rect(18, 408, 165, 22))
            .string_("Softening amount").stringColor_(white);
        softReadout = StaticText(w, Rect(411, 408, 75, 22));
        softReadout.string_(~nm3HighSoftAmount.round(0.01).asString)
            .stringColor_(white);
        Slider(w, Rect(188, 409, 210, 20))
            .value_(~nm3HighSoftAmount / 0.8)
            .action_({ |sl|
                ~nm3SetHighSoft.value(~nm3HighSoftOn, sl.value * 0.8);
                softReadout.string_(~nm3HighSoftAmount.round(0.01).asString);
                // The slider controls the underlying amount even when switched OFF.
            });
        Button(w, Rect(18, 452, 220, 32))
            .states_([["RESET LIVE TIMBRE", white, Color(0.25, 0.32, 0.41)]])
            .action_({
                ~nm3ResetLive.value;
                // Reopen to synchronize the slider visuals as well.
                w.close;
                { ~nm3OpenSound.value }.defer;
            });
        StaticText(w, Rect(18, 496, 465, 56))
            .string_("Slow and subtle: 5-12 s. Quick transitions: 0.08-0.5 s.\nLive settings are relative to each voice's own spawn timbre.")
            .stringColor_(white);
        w.onClose_({ ~nm3SoundWindow = nil });
        w.front;
    });
};

// AMBIENT PERFORMANCE PANEL. Reopens independently of the audio engine.
~nm3OpenAmbient = {
    var w, white, aqua, y, slider, modeMenu;
    if(~nm3AmbientWindow.notNil, {
        ~nm3AmbientWindow.front;
    }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - AMBIENT PERFORMANCE", Rect(250, 110, 530, 530));
        ~nm3AmbientWindow = w;
        w.view.background_(Color(0.09, 0.12, 0.17));
        StaticText(w, Rect(18, 12, 490, 30))
            .string_("AMBIENT / LONG RELEASE")
            .stringColor_(white).font_(Font("Helvetica", 17, true));
        StaticText(w, Rect(18, 48, 490, 48))
            .string_("These controls affect all sounding voices and future voices.\nBreathing is subtle and independent per voice; 0 depth = original Pulse sound.")
            .stringColor_(white);
        y = 104;
        slider = { |key, label, low, high, useExp=false|
            var v, lab, sl, valueText, val;
            lab = StaticText(w, Rect(18, y, 182, 23));
            lab.string_(label).stringColor_(white);
            val = ~nm3Ambient[key];
            if(val.isNil, { val = ~nm3P[\release] });
            sl = Slider(w, Rect(205, y + 1, 207, 21));
            sl.background_(Color(0.23, 0.27, 0.34));
            sl.knobColor_(aqua);
            sl.value_(if(useExp, { val.explin(low, high, 0, 1) },
                { val.linlin(low, high, 0, 1) }));
            valueText = StaticText(w, Rect(424, y, 88, 22));
            valueText.stringColor_(white);
            valueText.string_(val.round(0.01).asString);
            sl.action_({ |view|
                var newValue;
                newValue = if(useExp, { view.value.linexp(0, 1, low, high) },
                    { view.value.linlin(0, 1, low, high) });
                ~nm3SetAmbient.value(key, newValue);
                valueText.string_(newValue.round(0.01).asString);
            });
            y = y + 41;
        };
        slider.value(\release, "Release seconds (1-600)", 1, 600, true);
        slider.value(\breathDepth, "Level breathing", 0, 0.65);
        slider.value(\breathRate, "Level cycles / sec", 0.001, 0.2, true);
        slider.value(\spectralDepth, "Filter breathing (octaves)", 0, 1.8);
        slider.value(\spectralRate, "Filter cycles / sec", 0.001, 0.2, true);
        slider.value(\lag, "Ambient transition seconds", 0.05, 30, true);
        Button(w, Rect(18, 365, 155, 31))
            .states_([["LONG 60 s", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3SetAmbient.value(\release, 60) });
        Button(w, Rect(185, 365, 155, 31))
            .states_([["LONG 180 s", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3SetAmbient.value(\release, 180) });
        Button(w, Rect(352, 365, 155, 31))
            .states_([["RESET BREATH", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3ResetAmbient.value });
        StaticText(w, Rect(18, 413, 490, 23))
            .string_("ROOT MENU BEHAVIOR / CHORD PROGRESSIONS")
            .stringColor_(aqua).font_(Font("Helvetica", 13, true));
        modeMenu = PopUpMenu(w, Rect(18, 440, 490, 29));
        modeMenu.items_([
            "TRANSPOSE current targets (default)",
            "LOAD selected chord quality (Major/Minor/Penta/Fifths)",
            "HOLD targets (root changes only the label)"
        ]);
        modeMenu.value_(switch(~nm3RootBehavior,
            \transpose, { 0 }, \preset, { 1 }, \hold, { 2 }, { 0 }));
        modeMenu.action_({ |menu|
            ~nm3RootBehavior = [\transpose, \preset, \hold][menu.value];
        });
        StaticText(w, Rect(18, 480, 495, 40))
            .string_("Choose chord quality in the main window. Changing root can then\ntranspose existing selections or load that quality in the new key.")
            .stringColor_(white);
        w.onClose_({ ~nm3AmbientWindow = nil });
        w.front;
    });
};

// SERVER MONITOR
~nm3Receiver = OSCdef(\nm3PitchReceiver, { |msg|
    var id = msg[6].asInteger;
    // Ignore stale reports from released nodes; never reintroduce ghost dots.
    if(~nm3FindEntry.value(id).notNil and: {
        msg[3].asFloat > 15
    }, {
        ~nm3Data[id] = (freq: msg[3].asFloat, pan: msg[4].asFloat,
            cutoff: msg[5].asFloat, raw: msg[7].asFloat);
    });
}, '/nm3Pitch', s.addr);

// Default selectable targets: C minor pentatonic, MIDI 48..90.
// The root menu loads pentatonic targets in its new key; the note strip
// can then add/remove specific target pitches in different octaves.
~nm3ChordKind = \pentatonic;
~nm3ChooseChord.value(\pentatonic);

// LIVE MODULATION PANEL: organized by synthesis function.
// Independent window so none of these controls are clipped.
~nm3OpenMod = {
    var w, white, cyan, y, section, addSlider, addButton;
    if(~nm3ModWindow.notNil, {
        ~nm3ModWindow.front;
    }, {
        white = Color.white;
        cyan = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - LIVE MODULATION", Rect(280, 90, 560, 810));
        ~nm3ModWindow = w;
        w.view.background_(Color(0.08, 0.11, 0.16));
        StaticText(w, Rect(18, 10, 515, 30))
            .string_("LIVE MODULATION / ALL SOUNDING VOICES")
            .stringColor_(white).font_(Font("Helvetica", 16, true));
        StaticText(w, Rect(18, 41, 520, 45))
            .string_("Zero depths preserve raw Pulse > LPF. Rates and phases are\nindependent for each voice. All changes affect current + future voices.")
            .stringColor_(white);
        y = 98;
        section = { |label|
            StaticText(w, Rect(18, y, 510, 22))
                .string_(label).stringColor_(cyan)
                .font_(Font("Helvetica", 13, true));
            y = y + 28;
        };
        addSlider = { |key, label, low, high, exp=false|
            var lab, sl, readout, val;
            lab = StaticText(w, Rect(20, y, 175, 23));
            lab.string_(label).stringColor_(white);
            sl = Slider(w, Rect(200, y + 2, 240, 19));
            sl.background_(Color(0.21, 0.27, 0.35));
            sl.knobColor_(cyan);
            val = ~nm3Mod[key];
            sl.value_(if(exp, { val.explin(low, high, 0, 1) }, { val.linlin(low, high, 0, 1) }));
            readout = StaticText(w, Rect(452, y, 85, 23));
            readout.stringColor_(white);
            readout.string_(val.round(0.001).asString);
            sl.action_({ |view|
                var v;
                v = if(exp, { view.value.linexp(0, 1, low, high) },
                    { view.value.linlin(0, 1, low, high) });
                ~nm3SetMod.value(key, v);
                readout.string_(~nm3Mod[key].round(0.001).asString);
            });
            y = y + 31;
        };
        section.value("1  PULSE MOTION  -  moving waveform width");
        addSlider.value(\pwmDepth, "PWM depth", 0, 0.35);
        addSlider.value(\pwmRate, "PWM rate (Hz)", 0.003, 8, true);
        y = y + 10;
        section.value("2  PITCH MOTION  -  subtle vibrato");
        addSlider.value(\vibCents, "Vibrato depth (cents)", 0, 55);
        addSlider.value(\vibRate, "Vibrato rate (Hz)", 0.003, 8, true);
        y = y + 10;
        section.value("3  SPECTRAL MOTION  -  filter breathing");
        addSlider.value(\filterDepth, "Filter sweep (octaves)", 0, 3);
        addSlider.value(\filterRate, "Filter rate (Hz)", 0.003, 8, true);
        y = y + 10;
        section.value("4  AMPLITUDE / METALLIC TEXTURE");
        addSlider.value(\tremDepth, "Tremolo depth", 0, 0.95);
        addSlider.value(\tremRate, "Tremolo rate (Hz)", 0.003, 10, true);
        addSlider.value(\ringMix, "Ring texture mix", 0, 0.75);
        addSlider.value(\ringFreq, "Ring frequency (Hz)", 15, 900, true);
        y = y + 10;
        section.value("5  TRANSITION SPEED");
        addSlider.value(\lag, "Mod depth transition (s)", 0.08, 30, true);
        Button(w, Rect(20, 750, 245, 31))
            .states_([["RESET ALL MOD DEPTHS", white, Color(0.28, 0.34, 0.43)]])
            .action_({
                ~nm3ResetMod.value;
                ~nm3Write.value("Modulation depths reset. Reopen modulation panel to refresh slider positions.");
            });
        Button(w, Rect(277, 750, 260, 31))
            .states_([["QUICK TRANSITIONS (0.2 s)", white, Color(0.28, 0.34, 0.43)]])
            .action_({
                ~nm3SetMod.value(\lag, 0.2);
                ~nm3Write.value("Modulation transition: 0.2 seconds.");
            });
        w.onClose_({ ~nm3ModWindow = nil });
        w.front;
    });
};


// =====================================================
// 4.2 MULTI-VOICE EDITOR
// =====================================================
// One-click selection by default; MULTI mode toggles additional dots.
// Changes are absolute per voice (not repeatedly multiplied).
~nm3SelectAll = {
    ~nm3SelectedIDs = List.new;
    ~nm3Entries.value.do { |e| ~nm3SelectedIDs.add(e[\id]) };
    ~nm3SelectionStatus.value;
};
~nm3ClearSelection = {
    ~nm3SelectedIDs.clear;
    ~nm3Selected = nil;
    ~nm3SelectionStatus.value;
};
~nm3SelectCluster = {
    if(~nm3Selected.notNil, {
        ~nm3SelectedIDs = List.new;
        ~nm3Entries.value.do { |e|
            if(e[\cluster] == ~nm3Selected[\cluster], {
                ~nm3SelectedIDs.add(e[\id]);
            });
        };
        ~nm3SelectionStatus.value;
    });
};
~nm3SetSelectedVoice = { |key, value, lag=5|
    var parameter;
    parameter = switch(key,
        \gain, { \voiceGain },
        \tone, { \voiceTone },
        \width, { \voiceWidth },
        { nil }
    );
    if(parameter.notNil, {
        ~nm3SelectedIDs.asArray.do { |id|
            var e;
            e = ~nm3FindEntry.value(id);
            if(e.notNil, {
                e[parameter] = value;
                e[\synth].set(\voiceLag, lag.clip(0.08, 60), parameter, value);
            });
        };
    });
};
// Per-voice/cluster movement multipliers. Multi-select supports any set.
// Glide Run advances the pitch Sweep; Motion Run advances stereo drift
// and the filter envelope Sweep. 0 = pause; 1 = normal; >1 = faster.
~nm3SetSelectedSpeed = { |which, speed=1|
    var bounded, param, field, master;
    bounded = speed.clip(0, 4);
    field = if(which == \glide, { \glideScale }, { \motionScale });
    param = if(which == \glide, { \glideRun }, { \motionRun });
    master = if(which == \glide, { ~nm3Glide }, { ~nm3Motion });
    ~nm3SelectedIDs.asArray.do { |id|
        var e;
        e = ~nm3FindEntry.value(id);
        if(e.notNil, {
            e[field] = bounded;
            e[\synth].set(param, master * bounded);
        });
    };
};
~nm3OpenVoices = {
    var w, white, aqua, y, addSlider, selection;
    if(~nm3VoicesWindow.notNil, {
        ~nm3VoicesWindow.front;
    }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - SELECTED VOICES", Rect(180, 100, 510, 490));
        ~nm3VoicesWindow = w;
        w.view.background_(Color(0.10, 0.13, 0.18));
        StaticText(w, Rect(16, 10, 470, 26))
            .string_("VOICE INSPECTOR - LIVE EDITS")
            .font_(Font("Helvetica", 16, true)).stringColor_(white);
        selection = StaticText(w, Rect(16, 40, 475, 26));
        selection.stringColor_(aqua);
        ~nm3VoiceSummary = selection;
        ~nm3SelectionStatus.value;
        y = 80;
        addSlider = { |title, lo, hi, start, action|
            var sl, val;
            StaticText(w, Rect(18, y, 150, 22)).string_(title).stringColor_(white);
            sl = Slider(w, Rect(174, y, 225, 20));
            sl.background_(Color(0.24, 0.29, 0.36));
            sl.knobColor_(aqua);
            sl.value_(start.linlin(lo, hi, 0, 1));
            val = StaticText(w, Rect(405, y, 82, 22));
            val.stringColor_(white);
            val.string_(start.round(0.01).asString);
            sl.action_({ |control|
                var v;
                v = control.value.linlin(0, 1, lo, hi);
                val.string_(v.round(0.01).asString);
                action.value(v);
            });
            y = y + 38;
        };
        // Transition speed is a shared editor setting, not a synth-wide setting.
        ~nm3VoiceEditLag = ~nm3VoiceEditLag ? 5;
        addSlider.value("Transition seconds", 0.1, 30, ~nm3VoiceEditLag,
            { |v| ~nm3VoiceEditLag = v });
        addSlider.value("Voice level (0 = mute)", 0, 1.5, 1,
            { |v| ~nm3SetSelectedVoice.value(\gain, v, ~nm3VoiceEditLag) });
        addSlider.value("Filter tone multiplier", 0.12, 3, 1,
            { |v| ~nm3SetSelectedVoice.value(\tone, v, ~nm3VoiceEditLag) });
        addSlider.value("Pulse width offset", -0.3, 0.3, 0,
            { |v| ~nm3SetSelectedVoice.value(\width, v, ~nm3VoiceEditLag) });
        addSlider.value("Selected glide speed x", 0, 4, 1,
            { |v| ~nm3SetSelectedSpeed.value(\glide, v) });
        addSlider.value("Selected motion speed x", 0, 4, 1,
            { |v| ~nm3SetSelectedSpeed.value(\motion, v) });
        StaticText(w, Rect(18, 320, 465, 28))
            .string_("Adjust selected dots only. 0 = paused; 1 = normal; 4 = 4x.")
            .stringColor_(white);
        Button(w, Rect(18, 353, 146, 30))
            .states_([["SELECT ALL", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3SelectAll.value });
        Button(w, Rect(174, 353, 146, 30))
            .states_([["SELECT CLUSTER", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3SelectCluster.value });
        Button(w, Rect(330, 353, 158, 30))
            .states_([["CLEAR SELECTION", white, Color(0.24, 0.32, 0.40)]])
            .action_({ ~nm3ClearSelection.value });
        Button(w, Rect(18, 396, 229, 30))
            .states_([["RESET SELECTED TIMBRE", white, Color(0.24, 0.32, 0.40)]])
            .action_({
                ~nm3SetSelectedVoice.value(\gain, 1, ~nm3VoiceEditLag);
                ~nm3SetSelectedVoice.value(\tone, 1, ~nm3VoiceEditLag);
                ~nm3SetSelectedVoice.value(\width, 0, ~nm3VoiceEditLag);
            });
        Button(w, Rect(259, 396, 229, 30))
            .states_([["RELEASE SELECTED", white, Color(0.42, 0.22, 0.22)]])
            .action_({ ~nm3ReleaseSelected.value });
        w.onClose_({ ~nm3VoicesWindow = nil; ~nm3VoiceSummary = nil });
        w.front;
    });
};

// CONTROL OWNERSHIP / AUDIT QUICK VIEW (read-only).
// Manual placement & exact drag hold the oscillator pitch above gravity.
// Freeze temporarily overrides the hold; Resume restores it.
// Chord change / REVOICE explicitly clears manual holds.
// Organic field changes pan, timbre and free pitch without changing those holds.
~nm3ControlReport = {
    var placed, selected;
    placed = ~nm3Entries.value.count { |e| e[\manualHeld] == true };
    selected = ~nm3SelectedIDs.size;
    ~nm3Write.value("CONTROL REPORT | tracked " ++ ~nm3Entries.value.size
        ++ " | manually held " ++ placed
        ++ " | selected " ++ selected
        ++ " | gravity " ++ ~nm3GravityActive.asString
        ++ " effective " ++ ~nm3EffectiveGravity.value.round(0.01)
        ++ " | chord clock " ++ ~nm3SeqRunning.asString
        ++ " | orbit " ++ ~nm3OrbitEnabled.asString
        ++ " | frozen " ++ ~nm3FrozenPitch.asString);
};

// =====================================================
// 4.2 ROLLING CHORD SEQUENCER
// =====================================================
// Example: C minor, F minor, Ab major, G major
// Chord steps use pitch-class targets spanning C3 - F#6.
// Voice leading uses each voice's previous ASSIGNED target,
// never its moving audio frequency; this avoids tuning drift.
~nm3ParseSequence = { |input|
    var parsed, roots;
    parsed = List.new;
    roots = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    input.split($,).do { |step|
        var words, rootName, kindName, root, kind;
        words = step.stripWhiteSpace.split($ ).reject { |word| word.isEmpty };
        if(words.size >= 2, {
            rootName = words[0].toUpper;
            kindName = words[1].toLower;
            root = roots.indexOf(rootName);
            if(root.isNil, {
                root = switch(rootName,
                    "DB", { 1 }, "EB", { 3 }, "GB", { 6 },
                    "AB", { 8 }, "BB", { 10 }, "CB", { 11 },
                    { nil }
                );
            });
            kind = switch(kindName,
                "major", { \major }, "maj", { \major },
                "minor", { \minor }, "min", { \minor },
                "m", { \minor },
                "penta", { \pentatonic }, "pentatonic", { \pentatonic },
                "fifths", { \fifth }, "fifth", { \fifth },
                { nil }
            );
            if(root.notNil and: { kind.notNil }, {
                parsed.add((root: root, kind: kind));
            }, {
                ("Skipped invalid chord step: " ++ step).warn;
            });
        }, {
            ("Skipped chord step: " ++ step).warn;
        });
    };
    parsed;
};
~nm3SeqSetStatus = { |str|
    str.postln;
    { if(~nm3SeqStatus.notNil, { ~nm3SeqStatus.string_(str) }) }.defer;
};
// Balanced registration for chord changes: never choose all targets by
// independently finding the nearest pitch (which piles voices at range edges).
// Instead sort the active voices from low to high, choose target notes spread
// across the selected register, and assign them in order. This keeps distinct
// voices distributed over a chord with minimal crossing. No audio DSP changes.
~nm3SeqDistribute = {
    var entries, low, high, candidates, count, center;
    entries = ~nm3Entries.value.sort { |a, b|
        var aa, bb;
        aa = a[\gravityNote] ? a[\baseFreq].cpsmidi;
        bb = b[\gravityNote] ? b[\baseFreq].cpsmidi;
        if(aa == bb, { a[\id] < b[\id] }, { aa < bb });
    };
    count = entries.size;
    if(count > 0 and: { ~nm3Targets.notEmpty }, {
        switch(~nm3SeqVoicing,
            1, { low = 48; high = 90 },  // full keyboard / wide
            2, { low = 60; high = 78 },  // compact middle register
            { low = 55; high = 83 }      // balanced across ~2.3 octaves
        );
        candidates = ~nm3Targets.asArray.sort.select { |n|
            (n >= low) and: { n <= high }
        };
        // If this chord has no tones in the chosen band, use its full range.
        if(candidates.isEmpty, { candidates = ~nm3Targets.asArray.sort });
        entries.do { |e, i|
            var index, target;
            // Position across the ordered candidate notes, avoiding edge
            // pileups and keeping an approximate low-to-high voice order.
            index = (((i + 0.5) * candidates.size / count).floor)
                .asInteger.clip(0, candidates.size - 1);
            target = candidates[index];
            e[\gravityNote] = target;
            e[\synth].set(\gravityTarget, target);
        };
    });
};
// Shared application path for manual and scheduled chord changes.
// The preset function is exactly the function used by the major/minor buttons.
~nm3SeqApply = { |step|
    var before, changed, newTargets, root, kind;
    // Random fields are resolved separately on EACH visit to this step.
    root = if(step[\root] == 12, { 12.rand }, { step[\root] });
    kind = if(step[\kind] == \random, {
        [\major, \minor, \pentatonic, \fifth].choose
    }, { step[\kind] });
    ~nm3ReleaseManualHolds.value;
    before = ~nm3Entries.value.collect { |e| e[\gravityNote] };
    ~nm3GravityRoot = root.asInteger.clip(0, 11);
    ~nm3ChooseChord.value(kind);
    // A sequencer chord needs explicit voice allocation. Default spread modes
    // distribute across the register rather than stacking at extreme notes.
    if(~nm3SeqVoicing == 3, {
        ~nm3Revoice.value;  // optional original nearest-note behavior
    }, {
        ~nm3SeqDistribute.value;
    });
    ~nm3GravityActive = true;
    ~nm3ApplyGravity.value;
    ~nm3UpdateGravityButton.value;
    if(~nm3SeqSpawn, {
        ~nm3Launch.value(3);
        if(~nm3SeqVoicing == 3, {
            ~nm3Revoice.value;
        }, {
            ~nm3SeqDistribute.value;
        });
    });
    changed = 0;
    ~nm3Entries.value.do { |e, i|
        if(i < before.size and: { before[i] != e[\gravityNote] }, {
            changed = changed + 1;
        });
    };
    if(~nm3RootMenu.notNil, { ~nm3RootMenu.value_(~nm3GravityRoot) });
    // Exact Gravity from the sequencer must not permanently mask the
    // running organic field; restore the field's effective mix immediately.
    if(~nm3OrbitEnabled and: { ~nm3Motion > 0 }, {
        ~nm3OrbitTick.value;
    });
    ~nm3SeqSetStatus.value("Applied " ++ ~nm3Names[~nm3GravityRoot]
        ++ " " ++ kind.asString ++ " | reassigned "
        ++ changed ++ " voices / " ++ ~nm3Entries.value.size);
};
// Chord clock: elapsed time is checked repeatedly, never a single long wait.
// Duration edits take effect on the CURRENT step (not only the next one).
~nm3SeqUpdateClock = {
    var elapsed, remaining, progress, label;
    elapsed = if(~nm3SeqStepAt.notNil, {
        (SystemClock.seconds - ~nm3SeqStepAt).max(0)
    }, { 0 });
    remaining = (~nm3SeqSeconds - elapsed).max(0);
    progress = (elapsed / ~nm3SeqSeconds.max(0.01)).clip(0, 1);
    label = if(~nm3SeqRunning, {
        "NEXT IN " ++ remaining.round(0.1).asString ++ "s / "
            ++ ~nm3SeqSeconds.round(0.1).asString ++ "s ("
            ++ (progress * 100).round(1).asString ++ "%)"
    }, { "STOPPED / HOLD" });
    {
        if(~nm3SeqCountdown.notNil, { ~nm3SeqCountdown.string_(label) });
        if(~nm3SeqProgress.notNil, { ~nm3SeqProgress.value_(progress) });
    }.defer;
    elapsed;
};
~nm3SeqNext = {
    var step, current;
    if(~nm3SeqSteps.notEmpty, {
        current = ~nm3SeqIndex % ~nm3SeqSteps.size;
        step = ~nm3SeqSteps[current];
        ~nm3SeqApply.value(step);
        ~nm3SeqSetStatus.value("Step " ++ (current + 1) ++ "/"
            ++ ~nm3SeqSteps.size ++ " : " ++ ~nm3Names[~nm3GravityRoot]
            ++ " " ++ ~nm3ChordKind.asString ++ " | "
            ++ ~nm3Entries.value.size ++ " voices");
        ~nm3SeqIndex = (current + 1) % ~nm3SeqSteps.size;
        ~nm3SeqStepAt = SystemClock.seconds;
        ~nm3SeqUpdateClock.value;
    });
};
~nm3SeqStop = {
    ~nm3SeqRunning = false;
    if(~nm3SeqRoutine.notNil, { ~nm3SeqRoutine.stop; ~nm3SeqRoutine = nil });
    ~nm3SeqStepAt = nil;
    ~nm3ApplyGravity.value;
    ~nm3SeqSetStatus.value("STOPPED / HOLD. Manual chord buttons now take control.");
    ~nm3SeqUpdateClock.value;
};
~nm3SeqStart = {
    if(~nm3PathRunning, { ~nm3PathStop.value });
    if(~nm3SeqSteps.notEmpty, {
        ~nm3SeqStop.value;
        ~nm3SeqRunning = true;
        // AppClock owns all GUI changes, consistent with manual chord buttons.
        ~nm3SeqNext.value;
        ~nm3SeqRoutine = Routine({
            while({ ~nm3SeqRunning }, {
                if(~nm3SeqUpdateClock.value >= ~nm3SeqSeconds, {
                    ~nm3SeqNext.value;
                });
                0.1.wait;
            });
        }).play(AppClock);
    }, { ~nm3SeqSetStatus.value("Please add at least one chord step") });
};
// Read the actual note/quality dropdowns, not a stale text parser result.
~nm3SeqReadDropdowns = {
    var choices = [\major, \minor, \pentatonic, \fifth, \random], result;
    result = List.new;
    ~nm3SeqRootMenus.do { |m, i|
        if(m.notNil and: { ~nm3SeqKindMenus[i].notNil }, {
            result.add((root: m.value, kind: choices[~nm3SeqKindMenus[i].value]));
        });
    };
    ~nm3SeqSteps = result;
    ~nm3SeqDropdownSteps = result.asArray;
};
~nm3OpenSeq = {
    var w, white, aqua, durationSlider, durationText, qualities, roots;
    if(~nm3SeqWindow.notNil, { ~nm3SeqWindow.front }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        qualities = ["Major", "Minor", "Pentatonic", "Fifths", "RANDOM QUALITY"];
        roots = ~nm3Names ++ ["RANDOM ROOT"];
        w = Window("NOISEY - CHORD SEQUENCER", Rect(230, 85, 585, 690));
        ~nm3SeqWindow = w;
        w.view.background_(Color(0.10, 0.13, 0.18));
        StaticText(w, Rect(18, 12, 540, 27))
            .string_("CHORD PROGRESSION / GRAVITY TARGETS")
            .stringColor_(white).font_(Font("Helvetica", 16, true));
        StaticText(w, Rect(18, 42, 545, 43))
            .string_("Choose root AND chord type for each step. These use the same\nMajor / Minor / Penta / Fifths action as the main matrix.")
            .stringColor_(aqua);
        ~nm3SeqRootMenus = List.new;
        ~nm3SeqKindMenus = List.new;
        6.do { |i|
            var yy, step, rootMenu, kindMenu;
            yy = 96 + (i * 38);
            step = ~nm3SeqDropdownSteps.wrapAt(i);
            StaticText(w, Rect(20, yy, 88, 24))
                .string_("Step " ++ (i + 1)).stringColor_(white);
            rootMenu = PopUpMenu(w, Rect(110, yy, 150, 27));
            rootMenu.items_(roots).value_(step[\root]);
            kindMenu = PopUpMenu(w, Rect(275, yy, 190, 27));
            kindMenu.items_(qualities).value_(switch(step[\kind],
                \major, { 0 }, \minor, { 1 }, \pentatonic, { 2 }, \fifth, { 3 }, \random, { 4 }, { 1 }));
            ~nm3SeqRootMenus.add(rootMenu);
            ~nm3SeqKindMenus.add(kindMenu);
            rootMenu.action_({ ~nm3SeqReadDropdowns.value });
            kindMenu.action_({ ~nm3SeqReadDropdowns.value });
            Button(w, Rect(475, yy, 87, 27))
                .states_([["APPLY", white, Color(0.24, 0.36, 0.44)]])
                .action_({
                    ~nm3SeqStop.value;
                    ~nm3SeqReadDropdowns.value;
                    ~nm3SeqApply.value((root: rootMenu.value,
                        kind: [\major, \minor, \pentatonic, \fifth, \random][kindMenu.value]));
                });
        };
        StaticText(w, Rect(18, 340, 170, 20))
            .string_("Seconds per chord").stringColor_(white);
        durationSlider = Slider(w, Rect(188, 342, 288, 20));
        durationSlider.background_(Color(0.24, 0.29, 0.36));
        durationSlider.knobColor_(aqua);
        durationSlider.value_(~nm3SeqSeconds.linlin(2, 180, 0, 1));
        durationText = StaticText(w, Rect(486, 338, 80, 26));
        durationText.stringColor_(white);
        durationText.string_(~nm3SeqSeconds.round(1).asString ++ "s");
        durationSlider.action_({ |sl|
            ~nm3SeqSeconds = sl.value.linlin(0, 1, 2, 180);
            durationText.string_(~nm3SeqSeconds.round(1).asString ++ "s");
            ~nm3SeqUpdateClock.value;
        });
        Button(w, Rect(18, 383, 176, 33))
            .states_([["PLAY / RESTART", white, Color(0.20, 0.45, 0.35)]])
            .action_({
                ~nm3SeqReadDropdowns.value;
                ~nm3SeqIndex = 0;
                ~nm3SeqStart.value;
            });
        Button(w, Rect(205, 383, 174, 33))
            .states_([["NEXT CHORD", white, Color(0.24, 0.32, 0.40)]])
            .action_({
                ~nm3SeqReadDropdowns.value;
                ~nm3SeqNext.value;
            });
        Button(w, Rect(390, 383, 175, 33))
            .states_([["STOP / HOLD", white, Color(0.42, 0.22, 0.22)]])
            .action_({ ~nm3SeqStop.value });
        Button(w, Rect(18, 434, 267, 29))
            .states_([["RETUNE EXISTING", white, Color(0.24, 0.32, 0.40)],
                ["RETUNE + SPAWN 3", white, Color(0.20, 0.45, 0.35)]])
            .value_(if(~nm3SeqSpawn, { 1 }, { 0 }))
            .action_({ |b| ~nm3SeqSpawn = b.value == 1 });
        Button(w, Rect(299, 434, 266, 29))
            .states_([["CURRENT GRAVITY", white, Color(0.24, 0.32, 0.40)],
                ["EXACT GRAVITY", white, Color(0.20, 0.45, 0.35)]])
            .value_(if(~nm3SeqExact, { 1 }, { 0 }))
            .action_({ |b|
                ~nm3SeqExact = b.value == 1;
                ~nm3ApplyGravity.value;
            });
        ~nm3SeqStatus = StaticText(w, Rect(18, 479, 548, 39));
        ~nm3SeqStatus.stringColor_(aqua);
        ~nm3SeqStatus.string_("Stopped. PLAY cycles six chords; APPLY auditions one.");
        StaticText(w, Rect(18, 525, 548, 23))
            .string_("Main root/quality controls STOP playback before manual changes.")
            .stringColor_(white);
        ~nm3SeqCountdown = StaticText(w, Rect(18, 554, 548, 24));
        ~nm3SeqCountdown.stringColor_(aqua)
            .font_(Font("Helvetica", 14, true));
        ~nm3SeqProgress = Slider(w, Rect(18, 584, 548, 14));
        ~nm3SeqProgress.enabled_(false);
        ~nm3SeqProgress.value_(0);
        ~nm3SeqUpdateClock.value;
        StaticText(w, Rect(18, 611, 148, 25))
            .string_("Chord distribution").stringColor_(white);
        PopUpMenu(w, Rect(167, 611, 398, 27))
            .items_(["BALANCED - spread within 2+ octaves",
                "WIDE - use full note range",
                "CLOSE - keep voices near the middle",
                "NEAREST - old free voice-leading"])
            .value_(~nm3SeqVoicing)
            .action_({ |menu|
                ~nm3SeqVoicing = menu.value;
                // Reassign the current harmony immediately, even in playback.
                if(~nm3SeqVoicing == 3, {
                    ~nm3Revoice.value;
                }, {
                    ~nm3SeqDistribute.value;
                });
            });
        StaticText(w, Rect(18, 647, 546, 27))
            .string_("Random root and/or quality is chosen fresh at every visit to a step.")
            .stringColor_(aqua);
        w.onClose_({
            ~nm3SeqWindow = nil;
            ~nm3SeqStatus = nil;
            ~nm3SeqCountdown = nil;
            ~nm3SeqProgress = nil;
            ~nm3SeqRootMenus.clear;
            ~nm3SeqKindMenus.clear;
        });
        w.front;
    });
};

// =====================================================
// 4.4 ORGANIC FIELD: LANGUAGE-SIDE MODULATION OF 4.2 CONTROLS
// =====================================================
// No audio-graph additions. Uses existing pan, pitchOffset and xyBright.
// The coupled phase trajectory is strange-attractor-inspired; not Lorenz.
// Base values from voice dragging remain intact and are restored on OFF.
~nm3OrbitRestore = {
    ~nm3Entries.value.do { |e|
        e[\synth].set(\pan, e[\manualPan],
            \pitchOffset, e[\manualPitch], \xyBright, e[\xyBright]);
    };
};
~nm3OrbitSet = { |enabled|
    ~nm3OrbitEnabled = enabled;
    if(enabled, {
        ~nm3ApplyGravity.value;
        if(~nm3Motion > 0, { ~nm3OrbitTick.value });
    }, {
        ~nm3OrbitRestore.value;
        ~nm3ApplyGravity.value;
    });
};
~nm3OrbitPreset = { |preset|
    switch(preset,
        \off, { ~nm3OrbitSet.value(false) },
        \drift, {
            ~nm3Orbit[\rate] = 0.007;
            ~nm3Orbit[\coupling] = 0.7;
            ~nm3Orbit[\pan] = 0.15;
            ~nm3Orbit[\pitch] = 0.25;
            ~nm3Orbit[\filter] = 0.18;
            ~nm3OrbitSet.value(true);
        },
        \orbit, {
            ~nm3Orbit[\rate] = 0.025;
            ~nm3Orbit[\coupling] = 1.2;
            ~nm3Orbit[\pan] = 0.3;
            ~nm3Orbit[\pitch] = 0.85;
            ~nm3Orbit[\filter] = 0.3;
            ~nm3OrbitSet.value(true);
        },
        \wild, {
            ~nm3Orbit[\rate] = 0.07;
            ~nm3Orbit[\coupling] = 2.3;
            ~nm3Orbit[\pan] = 0.5;
            ~nm3Orbit[\pitch] = 1.4;
            ~nm3Orbit[\filter] = 0.75;
            ~nm3OrbitSet.value(true);
        }
    );
};
~nm3OrbitTick = {
    // Motion Memory has priority while playing: two independent systems
    // must not fight over pan/steer every 100 ms.
    if(~nm3OrbitEnabled and: { ~nm3Motion > 0 }
        and: { ~nm3PathRunning.not }
        and: { ~nm3PathHolding.not }, {
        var t, rate, warp;
        ~nm3OrbitTime = ~nm3OrbitTime
            + (~nm3Orbit[\tick] * ~nm3Motion.max(0));
        t = ~nm3OrbitTime;
        rate = ~nm3Orbit[\rate] * 2pi;
        warp = ~nm3Orbit[\coupling];
        // Gravity at 1.0 otherwise pins Y. Lower the effective blend only
        // while the field is running, and let the musician set permeability.
        ~nm3Entries.value.do { |e|
            var a, b, x, y, ph, rootPan, rootPitch, rootBright, mix;
            ph = e[\id] * 2.399963;
            // Independent orbit clock, so selected voices can accelerate
            // or pause without changing the rest of the constellation.
            if(e[\orbitClock].isNil, {
                e[\orbitClock] = t
                    - (~nm3Orbit[\tick] * ~nm3Motion);
            });
            e[\orbitClock] = e[\orbitClock]
                + (~nm3Orbit[\tick] * ~nm3Motion
                * (e[\motionScale] ? 1));
            a = (e[\orbitClock] * rate) + ph;
            b = (e[\orbitClock] * rate * 1.618034) + (ph * 0.71);
            x = (a + (b.sin * warp)).sin;
            y = (b + (x * warp)).cos;
            rootPan = e[\manualPan] ? 0;
            rootPitch = e[\manualPitch] ? 0;
            rootBright = e[\xyBright] ? 1;
            mix = ~nm3EffectiveGravity.value;
            // If a voice is deliberately positioned or frozen, don't hijack
            // its pitch: Orbit still animates pan and filter independently.
            e[\synth].set(\gravityMix,
                if(e[\manualHeld] == true, { 0 }, { mix }),
                \pan, (rootPan + (x * ~nm3Orbit[\pan])).clip(-1, 1),
                \pitchOffset, if((e[\manualHeld] == true) or: {
                    ~nm3FrozenPitch
                }, { rootPitch }, { rootPitch + (y * ~nm3Orbit[\pitch]) }),
                \xyBright, (rootBright
                    * (2 ** (x * ~nm3Orbit[\filter]))).clip(0.06, 6)
            );
        };
    });
};
~nm3OpenOrbit = {
    var w, white, aqua, addSlider, y, attackLabel;
    if(~nm3OrbitWindow.notNil, { ~nm3OrbitWindow.front }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        w = Window("NOISEY - ORGANIC MOTION & ATTACK", Rect(245, 125, 580, 530));
        ~nm3OrbitWindow = w;
        w.view.background_(Color(0.10, 0.13, 0.18));
        StaticText(w, Rect(16, 12, 548, 30))
            .string_("ORGANIC FIELD  /  LONG ATTACK")
            .stringColor_(white).font_(Font("Helvetica", 16, true));
        StaticText(w, Rect(16, 45, 548, 35))
            .string_("Sequencer Exact Gravity reduces Y motion unless Pitch Through Gravity is raised.\nFreeze All stops this field; Resume All restarts it.")
            .stringColor_(aqua);
        Button(w, Rect(16, 89, 130, 27))
            .states_([["FIELD OFF", white, Color(0.36, 0.25, 0.25)],
                ["FIELD ON", white, Color(0.17, 0.43, 0.34)]])
            .value_(if(~nm3OrbitEnabled, { 1 }, { 0 }))
            .action_({ |b| ~nm3OrbitSet.value(b.value == 1) });
        [ ["DRIFT", \drift], ["ORBIT", \orbit], ["WILD", \wild] ].do { |it, i|
            Button(w, Rect(155 + (i * 133), 89, 122, 27))
                .states_([[it[0], white, Color(0.24, 0.32, 0.40)]])
                .action_({ ~nm3OrbitPreset.value(it[1]) });
        };
        y = 136;
        addSlider = { |label, min, max, value, changed|
            var lab, sl, val;
            lab = StaticText(w, Rect(16, y, 170, 20));
            lab.string_(label).stringColor_(white);
            sl = Slider(w, Rect(191, y, 267, 18));
            sl.background_(Color(0.24, 0.29, 0.36));
            sl.knobColor_(aqua);
            sl.value_(value.linlin(min, max, 0, 1));
            val = StaticText(w, Rect(467, y, 91, 20));
            val.stringColor_(white).align_(\right);
            val.string_(value.round(0.01).asString);
            sl.action_({
                var v;
                v = sl.value.linlin(0, 1, min, max);
                changed.value(v);
                val.string_(v.round(0.01).asString);
            });
            y = y + 35;
        };
        addSlider.value("Field speed (Hz)", 0.002, 0.12, ~nm3Orbit[\rate],
            { |v| ~nm3Orbit[\rate] = v });
        addSlider.value("Nonlinear coupling", 0, 3.5, ~nm3Orbit[\coupling],
            { |v| ~nm3Orbit[\coupling] = v });
        addSlider.value("Stereo motion", 0, 1, ~nm3Orbit[\pan],
            { |v| ~nm3Orbit[\pan] = v });
        addSlider.value("Pitch motion (semitones)", 0, 3, ~nm3Orbit[\pitch],
            { |v| ~nm3Orbit[\pitch] = v });
        addSlider.value("Filter motion (octaves)", 0, 2, ~nm3Orbit[\filter],
            { |v| ~nm3Orbit[\filter] = v });
        addSlider.value("Pitch through gravity (0-1)", 0, 1,
            ~nm3Orbit[\permeability],
            { |v| ~nm3Orbit[\permeability] = v });
        StaticText(w, Rect(16, 359, 548, 22))
            .string_("VOICE ONSET  /  applies only to newly launched voices")
            .stringColor_(aqua).font_(Font("Helvetica", 12, true));
        y = 390;
        addSlider.value("Attack / fade-in (seconds)", 2, 120, ~nm3Attack,
            { |v| ~nm3Attack = v });
        StaticText(w, Rect(16, 435, 545, 78))
            .string_("Default 2s = original envelope; longer attacks use voice gain fade.\nIf the field looks X-only during sequencing: increase Pitch Through Gravity\nand Pitch Motion, or switch off Exact Gravity in the sequencer.")
            .stringColor_(white);
        w.onClose_({ ~nm3OrbitWindow = nil });
        w.front;
    });
};
~nm3OrbitRoutine = Routine({
    loop {
        ~nm3OrbitTick.value;
        ~nm3Orbit[\tick].wait;
    };
}).play(SystemClock);

// GUI - independent of sound engine, can be reopened
~nm3OpenGUI = {
    var w, left, map, white, aqua, back, y;
    var slider, btn, rightButton, dragVoice, dragMenu, driveTilt;
    var gravitySlider, gravityText, speedSlider, speedText, steerSlider, steerText;
    if(~nm3Window.notNil, {
        ~nm3Window.front;
    }, {
        white = Color.white;
        aqua = Color(0.45, 0.88, 0.95);
        back = Color(0.13, 0.16, 0.21);
        w = Window("NOISEY MAKER 4.15", Rect(60, 30, 1325, 995));
        ~nm3Window = w;
        w.view.background_(Color(0.07, 0.09, 0.13));
        // Essential: mouseOverAction fires WITHOUT holding a button.
        w.acceptsMouseOver_(true);
        left = CompositeView(w, Rect(10, 10, 405, 925));
        left.background_(back);
        StaticText(left, Rect(12, 8, 380, 28))
            .string_("NOISEY MAKER 4.15")
            .stringColor_(white).font_(Font("Helvetica", 19, true));

        // Small controls, consistently light text on dark panels
        slider = { |key, title, lo, hi, step=0, action=nil|
            var lab, sl, val;
            lab = StaticText(left, Rect(12, y, 143, 22));
            lab.string_(title).stringColor_(white);
            sl = Slider(left, Rect(157, y + 1, 150, 20));
            sl.background_(Color(0.23, 0.27, 0.34));
            sl.knobColor_(aqua);
            val = StaticText(left, Rect(313, y, 78, 22));
            val.stringColor_(white).align_(\right);
            sl.value_(~nm3P[key].linlin(lo, hi, 0, 1));
            val.string_(~nm3P[key].round(0.01).asString);
            sl.action_({
                var v;
                v = sl.value.linlin(0, 1, lo, hi);
                if(step > 0, { v = (v / step).round * step });
                ~nm3P[key] = v;
                val.string_(v.round(0.01).asString);
                if(action.notNil, { action.value(v) });
            });
            y = y + 27;
        };
        btn = { |title, x, yy, action|
            Button(left, Rect(x, yy, 183, 29))
                .states_([[title, white, Color(0.24, 0.32, 0.40)]])
                .action_(action);
        };
        rightButton = { |title, x, yy, width, action|
            Button(w, Rect(x, yy, width, 29))
                .states_([[title, white, Color(0.24, 0.32, 0.40)]])
                .action_(action);
        };

        y = 43;
        slider.value(\voices, "Voices", 1, 24, 1);
        slider.value(\spread, "Stereo spread", 0, 1, 0.01);
        slider.value(\ratio, "Glide ratio (span)", 1, 3, 0.01);
        slider.value(\glideTime, "Glide time (seconds)", 1, 240, 1);
        slider.value(\drift, "Stereo drift", 0, 0.6, 0.01);
        slider.value(\release, "Release seconds", 1, 90, 1);
        slider.value(\amp, "Voice amp", 0.001, 0.04, 0.001);
        StaticText(left, Rect(12, y, 375, 23))
            .string_("SPAWN SOUND / TIMBRE").stringColor_(aqua)
            .font_(Font("Helvetica", 13, true));
        y = y + 26;
        slider.value(\pulseWidth, "Pulse width", 0.08, 0.92, 0.01);
        slider.value(\noiseAir, "Noise / air", 0, 0.5, 0.01);
        slider.value(\resonance, "Filter resonance", 0.45, 1, 0.01);
        StaticText(left, Rect(12, y, 375, 23))
            .string_("FILTER ENVELOPE").stringColor_(aqua)
            .font_(Font("Helvetica", 13, true));
        y = y + 26;
        slider.value(\filterTime, "Filter duration", 5, 360, 1);
        slider.value(\filterEnd, "Final cutoff Hz", 150, 8000, 10);
        slider.value(\filterShape, "Filter curve", 0.3, 3, 0.05);
        StaticText(left, Rect(12, y, 375, 23))
            .string_("LIVE MOTION / GLOBAL").stringColor_(aqua)
            .font_(Font("Helvetica", 13, true));
        y = y + 26;
        ~nm3P[\brightness] = ~nm3Brightness;
        ~nm3P[\glideSpeed] = ~nm3Glide;
        ~nm3P[\motionSpeed] = ~nm3Motion;
        slider.value(\brightness, "Brightness (gentle)", 0.08, 1.5, 0.01,
            { |v| ~nm3SetBrightness.value(v) });
        slider.value(\glideSpeed, "Glide speed", 0, 2, 0.01,
            { |v| ~nm3SetGlide.value(v) });
        slider.value(\motionSpeed, "Motion speed", 0, 2, 0.01,
            { |v| ~nm3SetMotion.value(v) });
        slider.value(\stagger, "Release stagger", 0, 10, 0.1);

        y = y + 4;
        StaticText(left, Rect(12, y, 375, 21))
            .string_("PERFORMANCE / TRANSPORT").stringColor_(aqua)
            .font_(Font("Helvetica", 12, true));
        y = y + 23;
        btn.value("LAUNCH CLUSTER", 12, y, { ~nm3Launch.value });
        btn.value("LAUNCH ONE", 207, y, { ~nm3Launch.value(1) });
        y = y + 34;
        btn.value("FREEZE PITCH", 12, y, { ~nm3Freeze.value });
        btn.value("FREEZE ALL", 207, y, { ~nm3FreezeAll.value });
        y = y + 34;
        btn.value("RESUME PITCH", 12, y, { ~nm3Resume.value });
        btn.value("RESUME ALL", 207, y, { ~nm3ResumeAll.value });
        y = y + 34;
        btn.value("RELEASE NEWEST", 12, y,
            { ~nm3ReleaseLast.value(~nm3P[\stagger]) });
        btn.value("RELEASE OLDEST", 207, y,
            { ~nm3ReleaseOldest.value(~nm3P[\stagger]) });
        y = y + 34;
        btn.value("RELEASE ALL", 12, y,
            { ~nm3ReleaseAll.value(~nm3P[\stagger], 5) });
        btn.value("STOP NOW", 207, y, { ~nm3Stop.value });
        y = y + 36;
        StaticText(left, Rect(12, y, 375, 20))
            .string_("VOICE MANAGEMENT / SOUND WINDOWS")
            .stringColor_(aqua).font_(Font("Helvetica", 12, true));
        y = y + 21;
        btn.value("RELEASE SELECTED", 12, y, { ~nm3ReleaseSelected.value });
        btn.value("RELEASE RANDOM", 207, y, { ~nm3ReleaseRandom.value });
        y = y + 34;
        btn.value("THIN CLUSTERS", 12, y, { ~nm3ReleaseSparse.value });
        btn.value("LIVE TIMBRE...", 207, y, { ~nm3OpenSound.value });
        y = y + 34;
        btn.value("AMBIENT / RELEASE...", 12, y, { ~nm3OpenAmbient.value });
        btn.value("LIVE MODULATION...", 207, y, { ~nm3OpenMod.value });

        // Matrix: X = pan -1..1, Y = MIDI 48..90
        StaticText(w, Rect(430, 12, 680, 25))
            .string_("LIVE VOICE CONSTELLATION")
            .stringColor_(white).font_(Font("Helvetica", 16, true));
        // Separate modes ensure placement clicks never activate a drag.
        PopUpMenu(w, Rect(430, 37, 242, 26))
            .items_(["MAP: DRAG / SELECT", "MAP: CLICK TO SPAWN ONE",
                "MAP: CLICK TO SPAWN CLUSTER"])
            .value_(switch(~nm3MapTool, \placeOne, { 1 },
                \placeCluster, { 2 }, { 0 }))
            .action_({ |menu|
                ~nm3MapTool = [\drag, \placeOne, \placeCluster][menu.value];
            });
        rightButton.value("XY ROUTING...", 942, 35, 165,
            { ~nm3OpenXY.value });
        rightButton.value("VOICE EDIT...", 681, 35, 118,
            { ~nm3OpenVoices.value });
        ~nm3MultiButton = Button(w, Rect(807, 35, 125, 29));
        ~nm3MultiButton.states_([
            ["MULTI SELECT OFF", white, Color(0.24, 0.32, 0.40)],
            ["MULTI SELECT ON", white, Color(0.18, 0.50, 0.38)]
        ]);
        ~nm3MultiButton.value_(if(~nm3MultiSelect, { 1 }, { 0 }));
        ~nm3MultiButton.action_({ |b| ~nm3MultiSelect = (b.value == 1) });
        StaticText(w, Rect(835, 15, 55, 20))
            .string_("DRAG:").stringColor_(white);
        dragMenu = PopUpMenu(w, Rect(890, 12, 217, 25));
        dragMenu.items_(["INDIVIDUAL VOICE", "WHOLE CLUSTER"]);
        dragMenu.value_(if(~nm3DragMode == \cluster, { 1 }, { 0 }));
        dragMenu.action_({ |menu|
            ~nm3DragMode = if(menu.value == 1, { \cluster }, { \voice });
        });
        map = UserView(w, Rect(430, 65, 680, 390));
        ~nm3Map = map;
        map.background_(Color(0.05, 0.07, 0.11));
        map.drawFunc_({
            var width, height;
            width = map.bounds.width;
            height = map.bounds.height;
            Pen.strokeColor = Color(0.35, 0.42, 0.52, 0.45);
            9.do { |i|
                var x, yy;
                x = i.linlin(0, 8, 0, width);
                yy = i.linlin(0, 8, 0, height);
                Pen.moveTo(x@0); Pen.lineTo(x@height); Pen.stroke;
                Pen.moveTo(0@yy); Pen.lineTo(width@yy); Pen.stroke;
            };
            // Horizontal guides highlight selected gravity notes.
            // Note selection uses full-size buttons OUTSIDE the map.
            // Target guides correspond to actual MIDI frequencies.
            (48..90).do { |midiNote|
                var yy, noteName;
                if(true, {
                    yy = midiNote.linlin(48, 90, height - 18, 18);
                    Pen.strokeColor = if(~nm3Targets.includes(midiNote),
                        { Color(0.30, 0.95, 0.65, 0.8) },
                        { Color(0.32, 0.40, 0.47, 0.18) });
                    Pen.moveTo(0@yy);
                    Pen.lineTo((width - ~nm3TargetStrip)@yy);
                    Pen.stroke;
                    // Only selected note names shown to avoid overlapping labels.
                    if(~nm3Targets.includes(midiNote), {
                        noteName = ~nm3Names.wrapAt(midiNote)
                            ++ (midiNote.div(12) - 1).asString;
                        Pen.stringAtPoint(noteName, 8@(yy - 5),
                            Font("Helvetica", 9), Color(0.50, 1, 0.75));
                    });
                });
            };
            // Translucent click ripples last 2.5 seconds and are purely visual.
            ~nm3ClickRipples.do { |r|
                var age, fade, rad;
                age = SystemClock.seconds - r[\t];
                if(age >= 0 and: { age < 2.5 }, {
                    fade = (1 - (age / 2.5)).clip(0, 1);
                    rad = 8 + (age * 23);
                    Pen.strokeColor = Color(0.50, 0.94, 1.0, fade * 0.75);
                    Pen.addOval(Rect(r[\x] - rad, r[\y] - rad, rad * 2, rad * 2));
                    Pen.stroke;
                    Pen.strokeColor = Color(0.92, 0.99, 1.0, fade * 0.65);
                    Pen.moveTo((r[\x] - 8)@r[\y]);
                    Pen.lineTo((r[\x] + 8)@r[\y]);
                    Pen.moveTo(r[\x]@(r[\y] - 8));
                    Pen.lineTo(r[\x]@(r[\y] + 8));
                    Pen.stroke;
                });
            };
            // Display the SAME rounded motion trajectory that the player
            // sends to synths. No straight-line approximation or fake orbit.
            if(~nm3PathShow and: { ~nm3PathFrames.size > 1 }, {
                ~nm3Entries.value.do { |e|
                    var last, first, steps;
                    last = nil;
                    first = nil;
                    steps = ~nm3PathFrames.size;
                    steps.do { |segment|
                        10.do { |n|
                            var p, point;
                            p = ~nm3PathPoint.value(e[\id], segment, n / 10);
                            if(p.notNil, {
                                point = p[\pan].linlin(-1,1,14,width-14)
                                    @ p[\note].linlin(48,90,height-18,18);
                                if(last.notNil, {
                                    Pen.strokeColor = Color.hsv(
                                        (e[\cluster] * 0.13) % 1, 0.56, 0.9, 0.48);
                                    Pen.moveTo(last); Pen.lineTo(point); Pen.stroke;
                                });
                                if(first.isNil, { first = point });
                                last = point;
                            });
                        };
                    };
                    if(last.notNil and: { first.notNil }, {
                        Pen.strokeColor = Color.hsv(
                            (e[\cluster] * 0.13) % 1, 0.56, 0.9, 0.35);
                        Pen.moveTo(last); Pen.lineTo(first); Pen.stroke;
                    });
                };
            });
            ~nm3Entries.value.do { |e|
                var d, x, yy, radius, old, targetX, targetY, smooth;
                d = ~nm3Data[e[\id]];
                if(d.notNil, {
                    targetX = d[\pan].linlin(-1, 1, 14, width - ~nm3TargetStrip - 14);
                    // Actual audio report is not silently treated as C3/F#6.
                    // Edge labels disclose the real MIDI value if outside range.
                    targetY = d[\freq].cpsmidi.clip(48, 90)
                        .linlin(48, 90, height - 18, 18);
                    // Requests, gravity targets and actual sounded pitch are
                    // separate channels. A halo marks the pitch requested at
                    // placement; a diamond marks the assigned gravity note.
                    if(e[\manualNote].notNil or: { e[\baseLocked] == true }, {
                        var requestedMidi, rx, ry;
                        requestedMidi = (e[\manualNote] ? e[\baseFreq].cpsmidi);
                        rx = e[\manualPan].linlin(-1, 1, 14, width - 14);
                        ry = requestedMidi.clip(48, 90).linlin(48, 90, height - 18, 18);
                        Pen.strokeColor = Color(0.67, 0.86, 1, 0.60);
                        Pen.addOval(Rect(rx-10, ry-10, 20, 20));
                        Pen.stroke;
                        if((requestedMidi - d[\freq].cpsmidi).abs > 0.20, {
                            Pen.strokeColor = Color(0.52, 0.80, 0.95, 0.34);
                            Pen.moveTo(rx@ry); Pen.lineTo(targetX@targetY); Pen.stroke;
                        });
                    });
                    if(e[\gravityNote].notNil and: { ~nm3GravityActive }, {
                        var gy, gx;
                        gy = e[\gravityNote].clip(48, 90).linlin(48, 90, height - 18, 18);
                        gx = targetX;
                        Pen.strokeColor = Color(0.30, 1, 0.69, 0.75);
                        Pen.moveTo(gx@(gy-5)); Pen.lineTo((gx+5)@gy);
                        Pen.lineTo(gx@(gy+5)); Pen.lineTo((gx-5)@gy);
                        Pen.lineTo(gx@(gy-5)); Pen.stroke;
                    });
                    old = ~nm3Visual[e[\id]];
                    // Ease every visual update; audio still follows the server.
                    smooth = 0.20;
                    if(old.isNil, {
                        x = targetX;
                        yy = targetY;
                    }, {
                        x = old[0] + ((targetX - old[0]) * smooth);
                        yy = old[1] + ((targetY - old[1]) * smooth);
                    });
                    ~nm3Visual[e[\id]] = [x, yy];
                    radius = if(~nm3SelectedIDs.includes(e[\id]), { 10 }, { 6 });
                    Pen.fillColor = Color.hsv((e[\cluster] * 0.13) % 1, 0.5, 0.95);
                    Pen.addOval(Rect(x-radius, yy-radius, radius*2, radius*2));
                    Pen.fill;
                    Pen.stringAtPoint(e[\id].asString, (x+8)@(yy-12),
                        Font("Helvetica", 10), Color.white);
                    if(d[\freq].cpsmidi < 48 or: { d[\freq].cpsmidi > 90 }, {
                        Pen.stringAtPoint(
                            if(d[\freq].cpsmidi < 48, { "v " }, { "^ " })
                                ++ d[\freq].cpsmidi.round(0.1).asString,
                            (x-4).clip(5, width-92)@(
                                if(d[\freq].cpsmidi < 48, { height-34 }, { 6 })),
                            Font("Helvetica", 10, true), Color(1, 0.68, 0.34));
                    });
                });
            };
        });
        // Dynamic gesture labels; physical pan/pitch display stays consistent.
        ~nm3XLabel = StaticText(w, Rect(430, 457, 680, 19));
        ~nm3XLabel.stringColor_(white);
        ~nm3YLabel = StaticText(w, Rect(430, 476, 680, 19));
        ~nm3YLabel.stringColor_(aqua);
        ~nm3UpdateAxisLabels.value;

        // Drag a voice or its whole cluster, with the same gesture.
        // Each member retains its relative pitch and stereo spacing.
        // No jump on mouse down; gravity targets reassigned on release.
        dragVoice = { |x, yy|
            var a, deltaX, deltaY;
            a = ~nm3DragStart;
            if(a.notNil, {
                deltaX = ((x - a[\x]) / (map.bounds.width - 28)) * 2;
                // Mouse movement is RELATIVE to mouse-down, and scaled using
                // the displayed 48..90 MIDI range (not XY mapping depth).
                // This prevents a large negative jump when clicking a high dot.
                deltaY = (a[\y] - yy) * (42 / (map.bounds.height - 36))
                    * ~nm3SteerSensitivity;
                ~nm3DragMembers.do { |m|
                    var e, newPan, intendedMidi, xDelta, yDelta;
                    e = m[\entry];
                    xDelta = deltaX; // physical pan follows the graph at full sensitivity
                    yDelta = (deltaY / ~nm3PitchRange.max(1)) * 2 * ~nm3MapDepth;
                    // Optional layered pitch steering even when Y is mapped
                    // to filter, level, pan or pulse width.
                    if(~nm3YPitchAssist and: {
                        [\pitch, \pitchBright].includes(~nm3YMap).not
                    }, {
                        intendedMidi = (m[\midi] + deltaY).clip(48, 90);
                        e[\dragMidi] = intendedMidi;
                        e[\synth].set(\steerTarget, intendedMidi, \steerMix, 1);
                    });
                    // Each axis can control pan, pitch, timbre, or level.
                    // The mapping is based on the value captured at mouse-down,
                    // so values do not accumulate or jump unexpectedly.
                    [ [~nm3XMap, xDelta, m], [~nm3YMap, yDelta, m] ].do { |item|
                        var dest, amount;
                        dest = item[0]; amount = item[1];
                        switch(dest,
                            \pan, {
                                newPan = (m[\pan] + amount).clip(-1, 1);
                                e[\manualPan] = newPan;
                                e[\synth].set(\pan, newPan);
                            },
                            \pitch, {
                                intendedMidi = (m[\midi] + deltaY)
                                    .clip(48, 90);
                                e[\dragMidi] = intendedMidi;
                                e[\synth].set(\steerTarget, intendedMidi,
                                    \steerMix, 1);
                            },
                            \brightness, {
                                e[\xyBright] = (m[\bright] * (2 ** (amount * 2 * ~nm3MapDepth)))
                                    .clip(0.18, 4);
                                e[\synth].set(\xyBright, e[\xyBright]);
                            },
                            \pulse, {
                                e[\xyPulse] = (m[\pulse] + (amount * 0.35 * ~nm3MapDepth))
                                    .clip(0.08, 0.92);
                                e[\synth].set(\pulseWidth, e[\xyPulse]);
                            },
                            \panBright, {
                                newPan = (m[\pan] + amount).clip(-1, 1);
                                e[\manualPan] = newPan;
                                e[\xyBright] = (m[\bright] * (2 ** (amount * ~nm3MapDepth))).clip(0.18, 4);
                                e[\synth].set(\pan, newPan, \xyBright, e[\xyBright]);
                            },
                            \pitchBright, {
                                intendedMidi = (m[\midi] + deltaY).clip(48, 90);
                                e[\dragMidi] = intendedMidi;
                                e[\xyBright] = (m[\bright] * (2 ** (amount * ~nm3MapDepth))).clip(0.18, 4);
                                e[\synth].set(\steerTarget, intendedMidi, \steerMix, 1,
                                    \xyBright, e[\xyBright]);
                            },
                            \level, {
                                e[\xyLevel] = (m[\level] * (2 ** (amount * ~nm3MapDepth)))
                                    .clip(0.3, 1.6);
                                e[\synth].set(\xyLevel, e[\xyLevel]);
                            }
                        );
                    };
                };
            });
        };
        driveTilt = { |x, yy|
            if(~nm3TiltEnabled and: { ~nm3DragStart.isNil } and: { ~nm3MapTool == \drag }, {
                ~nm3SetTilt.value(
                    x.linlin(0, map.bounds.width, -1, 1),
                    yy.linlin(0, map.bounds.height, 1, -1)
                );
            });
        };
        map.mouseDownAction_({ |view, x, yy|
            var closest, maxDistance;
            if(~nm3MapTool != \drag, {
                ~nm3DragStart = nil;
                ~nm3DragMembers.clear;
                ~nm3LaunchAt.value(if(~nm3MapTool == \placeOne, { 1 },
                    { ~nm3P[\voices] }), x, yy,
                    map.bounds.width, map.bounds.height);
            }, {
            closest = nil;
            maxDistance = 24;
            ~nm3Entries.value.do { |e|
                var d, visual, px, py, dist;
                d = ~nm3Data[e[\id]];
                visual = ~nm3Visual[e[\id]];
                if(d.notNil, {
                    if(visual.notNil, {
                        px = visual[0]; py = visual[1];
                    }, {
                        px = d[\pan].linlin(-1, 1, 14, map.bounds.width - 14);
                        py = d[\freq].cpsmidi.clip(48, 90)
                            .linlin(48, 90, map.bounds.height - 18, 18);
                    });
                    dist = ((px-x).squared + (py-yy).squared).sqrt;
                    if(dist < maxDistance, { maxDistance = dist; closest = e });
                });
            };
            if(closest.notNil, {
                if(~nm3MultiSelect, {
                    if(~nm3SelectedIDs.includes(closest[\id]), {
                        ~nm3SelectedIDs.remove(closest[\id]);
                        closest = nil;
                    }, {
                        ~nm3SelectedIDs.add(closest[\id]);
                    });
                }, {
                    ~nm3SelectedIDs.clear;
                    ~nm3SelectedIDs.add(closest[\id]);
                });
            });
            ~nm3Selected = closest;
            ~nm3SelectionStatus.value;
            ~nm3DragMembers = List.new;
            ~nm3DragStart = nil;
            if(closest.notNil, {
                var members;
                members = if(~nm3DragMode == \cluster, {
                    ~nm3Entries.value.select { |e|
                        e[\cluster] == closest[\cluster]
                    }
                }, { [closest] });
                members.do { |e|
                    var d;
                    d = ~nm3Data[e[\id]];
                    if(d.notNil, {
                        ~nm3DragMembers.add((entry: e, pan: e[\manualPan],
                            midi: (e[\manualNote] ? d[\freq].cpsmidi),
                            bright: e[\xyBright], level: e[\xyLevel],
                            pulse: e[\xyPulse]));
                    });
                };
                ~nm3DragStart = (x: x, y: yy, moved: false);
            }, {
                driveTilt.value(x, yy);
            });
            }); // end drag/select mode; placement only launches
        });
        map.mouseMoveAction_({ |view, x, yy|
            // Includes tilt updates WHILE the mouse is held.
            driveTilt.value(x, yy);
            if(~nm3DragStart.notNil, {
                if(((x - ~nm3DragStart[\x]).abs
                    + (yy - ~nm3DragStart[\y]).abs) > 3, {
                    ~nm3DragStart[\moved] = true;
                    dragVoice.value(x, yy);
                });
            });
        });
        // Crucial: mouse-over moves the tilt with NO click required.
        map.mouseOverAction_({ |view, x, yy|
            driveTilt.value(x, yy);
        });
        map.mouseLeaveAction_({
            // Attractor offsets are intentionally retained.
        });
        map.mouseUpAction_({
            if(~nm3DragStart.notNil and: { ~nm3DragStart[\moved] }, {
                ~nm3DragMembers.do { |m|
                    var e, intended, nearest;
                    e = m[\entry];
                    intended = e[\dragMidi];
                    if(intended.notNil, {
                        // Dragged notes now use steering; freshly clicked
                        // undragged voices remain pinned by their base frequency.
                        e[\baseLocked] = false;
                        // Always respect the note where the user released.
                        // If exact snap is ON and a target is close, select it.
                        // If the enabled targets are much farther away (e.g.
                        // only C3 is enabled), HOLD the dragged pitch instead
                        // of sending every note to the bottom of the matrix.
                        nearest = nil;
                        if(~nm3GravityActive and: { ~nm3Targets.notEmpty }, {
                            nearest = ~nm3Targets.asArray.minItem { |n|
                                (n - intended).abs
                            };
                        });
                        if(~nm3SnapDrag and: { nearest.notNil } and: {
                            (nearest - intended).abs <= 3.5
                        }, {
                            // Snap via a persistent manual pitch hold. This
                            // stays in tune even while partial gravity and
                            // Organic Motion run (until explicit REVOICE).
                            e[\gravityNote] = nearest;
                            e[\manualHeld] = true;
                            e[\manualNote] = nearest;
                            e[\synth].set(\gravityTarget, nearest,
                                \steerTarget, nearest, \steerMix, 1);
                        }, {
                            e[\manualHeld] = true;
                            e[\manualNote] = intended;
                            e[\synth].set(\steerTarget, intended,
                                \steerMix, 1);
                        });
                    });
                    e[\dragMidi] = nil;
                };
            });
        // Keep the clicked selection after mouse-up for RELEASE SELECTED.
            ~nm3SelectionStatus.value;
            ~nm3DragMembers.clear;
            ~nm3DragStart = nil;
        });

        StaticText(w, Rect(430, 500, 680, 22))
            .string_("HARMONIC GRAVITY - SELECT TARGET NOTES AT RIGHT")
            .stringColor_(white).font_(Font("Helvetica", 13, true));
        ~nm3RootMenu = PopUpMenu(w, Rect(430, 528, 135, 29));
        ~nm3RootMenu.items_(~nm3Names).value_(~nm3GravityRoot)
            .action_({ |menu|
                // Root changes the NEXT preset; it does not overwrite
                // the player's manually chosen note selection.
                if(~nm3SeqRunning, { ~nm3SeqStop.value });
                ~nm3SetRoot.value(menu.value);
                ("Root: " ++ ~nm3Names[~nm3GravityRoot]
                    ++ " / mode " ++ ~nm3RootBehavior.asString).postln;
            });
        ~nm3GravityButton = Button(w, Rect(580, 528, 170, 29));
        ~nm3GravityButton.states_([[
            if(~nm3GravityActive, { "RESHUFFLE VOICING" }, { "GRAVITY ON" }),
            white, Color(0.24, 0.32, 0.40)
        ]]);
        ~nm3GravityButton.action_({ ~nm3GravityOn.value });
        rightButton.value("GRAVITY OFF", 760, 528, 170,
            { ~nm3GravityOff.value });
        rightButton.value("SNAPSHOT", 940, 528, 170,
            { ~nm3Snapshot.value });
        StaticText(w, Rect(430, 555, 150, 22))
            .string_("Gravity strength")
            .stringColor_(white);
        gravitySlider = Slider(w, Rect(590, 557, 330, 18));
        gravitySlider.background_(Color(0.23, 0.27, 0.34));
        gravitySlider.knobColor_(aqua);
        gravitySlider.value_(~nm3GravityWeight);
        gravityText = StaticText(w, Rect(930, 554, 180, 25));
        gravityText.stringColor_(white);
        gravityText.string_(~nm3GravityWeight.round(0.01).asString ++ " (target blend)");
        gravitySlider.action_({ |sl|
            ~nm3SetGravityWeight.value(sl.value);
            gravityText.string_(sl.value.round(0.01).asString ++ " (target blend)");
        });
        StaticText(w, Rect(430, 584, 150, 22))
            .string_("Gravity speed").stringColor_(white);
        speedSlider = Slider(w, Rect(590, 586, 330, 18));
        speedSlider.background_(Color(0.23, 0.27, 0.34));
        speedSlider.knobColor_(aqua);
        speedSlider.value_(~nm3GravitySpeed);
        speedText = StaticText(w, Rect(930, 582, 180, 25));
        speedText.stringColor_(white);
        speedText.string_(~nm3GravitySpeed.round(0.01).asString);
        speedSlider.action_({ |sl|
            ~nm3SetGravitySpeed.value(sl.value);
            speedText.string_(sl.value.round(0.01).asString);
        });
        StaticText(w, Rect(430, 611, 150, 22))
            .string_("Y drag sensitivity").stringColor_(white);
        steerSlider = Slider(w, Rect(590, 613, 330, 18));
        steerSlider.background_(Color(0.23, 0.27, 0.34));
        steerSlider.knobColor_(aqua);
        steerSlider.value_(~nm3SteerSensitivity.linlin(0.1, 2, 0, 1));
        steerText = StaticText(w, Rect(930, 609, 180, 25));
        steerText.stringColor_(white);
        steerText.string_(~nm3SteerSensitivity.round(0.01).asString ++ "x");
        steerSlider.action_({ |sl|
            ~nm3SteerSensitivity = sl.value.linlin(0, 1, 0.1, 2);
            steerText.string_(~nm3SteerSensitivity.round(0.01).asString ++ "x");
        });
        rightButton.value("MINOR", 430, 645, 105,
            { if(~nm3SeqRunning, { ~nm3SeqStop.value }); ~nm3RememberChord.value(\minor) });
        rightButton.value("MAJOR", 545, 645, 105,
            { if(~nm3SeqRunning, { ~nm3SeqStop.value }); ~nm3RememberChord.value(\major) });
        rightButton.value("PENTA", 660, 645, 105,
            { if(~nm3SeqRunning, { ~nm3SeqStop.value }); ~nm3RememberChord.value(\pentatonic) });
        rightButton.value("FIFTHS", 775, 645, 105,
            { if(~nm3SeqRunning, { ~nm3SeqStop.value }); ~nm3RememberChord.value(\fifth) });
        rightButton.value("CLEAR", 890, 645, 105,
            { ~nm3ClearTargets.value });
        rightButton.value("RESET STEER", 1005, 645, 105,
            { ~nm3ResetSteering.value });
        Button(w, Rect(430, 682, 232, 29))
            .states_([
                ["DRAG SNAP: EXPRESSIVE", white, Color(0.24, 0.32, 0.40)],
                ["DRAG SNAP: EXACT ON", white, Color(0.18, 0.50, 0.38)]
            ])
            .value_(if(~nm3SnapDrag, { 1 }, { 0 }))
            .action_({ |b| ~nm3SnapDrag = (b.value == 1) });
        rightButton.value("VOICING PATH...", 674, 682, 202,
            { ~nm3OpenPath.value });
        StaticText(w, Rect(886, 686, 224, 22))
            .string_("5-step curved motion memory")
            .stringColor_(aqua);
        ~nm3Status = StaticText(w, Rect(430, 725, 680, 25));
        ~nm3Status.stringColor_(white);
        ~nm3Info = TextView(w, Rect(430, 758, 680, 150));
        ~nm3Info.editable_(false);
        ~nm3Info.background_(Color(0.04, 0.06, 0.09));
        ~nm3Info.stringColor_(white);
        ~nm3Info.font_(Font("Monaco", 11));
        ~nm3Info.string_(~nm3LastSnapshot);
        ~nm3Info.stringColor_(Color.white);
        ~nm3Info.background_(Color(0.04, 0.06, 0.09));

        ~nm3SelectionText = StaticText(w, Rect(430, 922, 680, 22));
        ~nm3SelectionText.stringColor_(white);
        ~nm3SelectionStatus.value;
        ~nm3PitchInspector = StaticText(w, Rect(430, 945, 680, 27));
        ~nm3PitchInspector.stringColor_(aqua)
            .string_("PITCH INSPECTOR  |  Select a voice to compare requested, gravity and actual pitch");
        // DEDICATED TARGET SELECTOR: C3 to F#6, four octave columns.
        // Each note gets a real GUI button, eliminating the tiny hit areas
        // that made the earlier strip appear to toggle only C3.
        ~nm3TargetButtons = IdentityDictionary.new;
        StaticText(w, Rect(1125, 12, 185, 26))
            .string_("GRAVITY TARGETS")
            .stringColor_(white).font_(Font("Helvetica", 14, true));
        StaticText(w, Rect(1125, 41, 185, 42))
            .string_("Green = active target.\nRoot + preset replaces selection")
            .stringColor_(aqua);
        [3, 4, 5, 6].do { |octave, col|
            StaticText(w, Rect(1125 + (col * 45), 85, 43, 20))
                .string_("Oct " ++ octave)
                .stringColor_(white);
            12.do { |row|
                var midiNote, b, noteName;
                midiNote = ((octave + 1) * 12) + row;
                if(midiNote <= 90, {
                    noteName = ~nm3Names[row];
                    b = Button(w, Rect(
                        1125 + (col * 45), 108 + (row * 28), 43, 25
                    ));
                    b.states_([
                        [noteName, Color.white, Color(0.23, 0.27, 0.34)],
                        [noteName, Color.white, Color(0.18, 0.50, 0.38)]
                    ]);
                    b.value_(if(~nm3Targets.includes(midiNote), { 1 }, { 0 }));
                    b.action_({ |button|
                        if(button.value == 1, {
                            if(~nm3Targets.includes(midiNote).not, {
                                ~nm3Targets.add(midiNote);
                            });
                        }, {
                            ~nm3Targets.remove(midiNote);
                        });
                        ~nm3RefreshTargets.value;
                        ("TARGET " ++ noteName ++ octave ++ ": "
                            ++ if(button.value == 1, { "ON" }, { "OFF" })).postln;
                    });
                    ~nm3TargetButtons[midiNote] = b;
                });
            };
        };
        // Tilt board controls live below the target-note buttons.
        StaticText(w, Rect(1125, 466, 190, 24))
            .string_("MOUSE ATTRACTOR")
            .stringColor_(white).font_(Font("Helvetica", 14, true));
        ~nm3TiltButton = Button(w, Rect(1125, 493, 186, 31));
        ~nm3TiltButton.states_([
            ["ATTRACT OFF", Color.white, Color(0.25, 0.31, 0.40)],
            ["ATTRACT ON", Color.white, Color(0.18, 0.50, 0.38)]
        ]);
        ~nm3TiltButton.value_(if(~nm3TiltEnabled, { 1 }, { 0 }));
        ~nm3TiltButton.action_({ ~nm3ToggleTilt.value });
        ~nm3TiltLabel = StaticText(w, Rect(1125, 528, 190, 39));
        ~nm3TiltLabel.stringColor_(white);
        ~nm3TiltLabel.string_(if(~nm3TiltEnabled,
            { "ON: move pointer to attract" },
            { "OFF: positions are retained" }));
        StaticText(w, Rect(1125, 575, 190, 22))
            .string_("Tilt intensity").stringColor_(white);
        ~nm3TiltSlider = Slider(w, Rect(1125, 604, 186, 22));
        ~nm3TiltSlider.background_(Color(0.23, 0.27, 0.34));
        ~nm3TiltSlider.knobColor_(aqua);
        ~nm3TiltSlider.value_(~nm3TiltIntensity);
        ~nm3TiltSlider.action_({ |sl| ~nm3SetTiltIntensity.value(sl.value) });
        StaticText(w, Rect(1125, 640, 185, 20))
            .string_("Drag pitch range").stringColor_(white);
        ~nm3PitchRangeSlider = Slider(w, Rect(1125, 665, 186, 20));
        ~nm3PitchRangeSlider.background_(Color(0.23, 0.27, 0.34));
        ~nm3PitchRangeSlider.knobColor_(aqua);
        ~nm3PitchRangeSlider.value_(~nm3PitchRange.linlin(4, 30, 0, 1));
        ~nm3PitchRangeSlider.action_({ |sl|
            ~nm3PitchRange = sl.value.linlin(0, 1, 4, 30);
        });
        StaticText(w, Rect(1125, 704, 185, 90))
            .string_("Hover: attract voices gently\nDrag mode: voice or cluster\nXY affects gestures, not spawn sound.\nUse REVOICE to choose fresh targets.")
            .stringColor_(white);
        rightButton.value("REVOICE TARGETS", 1125, 804, 186, {
            ~nm3Revoice.value;
            "Gravity targets reassigned from underlying pitches.".postln;
        });
        rightButton.value("CHORD SEQUENCER...", 1125, 846, 186, {
            ~nm3OpenSeq.value;
        });
        rightButton.value("ORGANIC MOTION...", 1125, 885, 186, {
            ~nm3OpenOrbit.value;
        });
        rightButton.value("SPAWN WAVEFORMS...", 1125, 924, 186, {
            ~nm3OpenWave.value;
        });
        ~nm3Update.value;
        ~nm3Refresh = Routine({
            var tick;
            tick = 0;
            loop {
                map.refresh;
                tick = tick + 1;
                if((tick % 5) == 0 and: { ~nm3PitchInspector.notNil }, {
                    var e, d, requested, gravity, actual, raw, message;
                    e = ~nm3Selected;
                    if(e.isNil, {
                        message = "PITCH INSPECTOR  |  Select a dot  |  Halo=requested  Diamond=gravity  Dot=audio";
                    }, {
                        d = ~nm3Data[e[\id]];
                        requested = (e[\manualNote] ? e[\baseFreq].cpsmidi).round(0.1);
                        gravity = if(e[\gravityNote].notNil,
                            { e[\gravityNote].round(0.1).asString }, { "none" });
                        actual = if(d.notNil, { d[\freq].cpsmidi.round(0.1).asString }, { "awaiting report" });
                        raw = if(d.notNil, { d[\raw].cpsmidi.round(0.1).asString }, { "--" });
                        message = "V" ++ e[\id] ++ "  request " ++ requested
                            ++ "  |  gravity " ++ gravity ++ "  |  raw " ++ raw
                            ++ "  |  SOUNDING " ++ actual ++ " (MIDI)";
                    });
                    ~nm3PitchInspector.string_(message);
                });
                0.05.wait;
            };
        }).play(AppClock);
        w.onClose_({
            if(~nm3Refresh.notNil, { ~nm3Refresh.stop; ~nm3Refresh = nil });
            ~nm3Window = nil;
            ~nm3Map = nil;
            ~nm3Info = nil;
            ~nm3Status = nil;
            ~nm3Selected = nil;
            ~nm3RootMenu = nil;
            ~nm3GravityButton = nil;
            ~nm3MultiButton = nil;
            ~nm3DragStart = nil;
            ~nm3DragMembers.clear;
            ~nm3TargetButtons = IdentityDictionary.new;
            ~nm3TiltButton = nil;
            ~nm3TiltLabel = nil;
            ~nm3SelectionText = nil;
            ~nm3PitchInspector = nil;
            ~nm3XLabel = nil;
            ~nm3YLabel = nil;
        });
        w.front;
    });
};

// START ENGINE + OPEN PANEL
s.waitForBoot({
    ~nm3Group = Group.head(s);
    { ~nm3OpenGUI.value; "NOISEY MAKER 4.14 READY (diagnostic constellation + precise mouse gestures)".postln }.defer;
});
)

// Optional commands - evaluate individually after setup:
// ~nm3OpenWave.value;       // Select waveform for future clusters
// ~nm3OpenGUI.value;        // Reopen panel
// ~nm3Launch.value(8);     // Launch eight voices
// ~nm3Freeze.value;        // Freeze pitches + snapshot
// ~nm3FreezeAll.value;     // Freeze all motion + snapshot
// ~nm3ResumeAll.value;     // Continue
// ~nm3GravityOn.value;     // Enable; press again to reshuffle current voicing
// ~nm3ShuffleVoicing.value; // Captures a voicing history frame each time
// ~nm3OpenPath.value;       // Loop last 2-5 reshuffles or manual chord changes
// ~nm3OpenSeq.value;        // Mix fixed chords with random root/quality steps
// ~nm3Revoice.value;       // Explicitly reassign voices to nearest target
// ~nm3GravityOff.value;    // Return from harmony
// ~nm3ReleaseLast.value(3);
// ~nm3ReleaseAll.value(2, 6);
// ~nm3ChooseChord.value(\minor); // Select C minor target notes
// ~nm3SetGravityWeight.value(1); // Full target convergence
// ~nm3SetGravitySpeed.value(0.2); // Slower transition
// ~nm3ResetSteering.value; // Reset pitch steering offsets
// ~nm3ReleaseSelected.value; // release clicked voice only
// ~nm3ReleaseRandom.value;   // release one random voice
// ~nm3ReleaseSparse.value;   // thin every cluster by one voice
// ~nm3OpenSound.value;      // independent LIVE TIMBRE panel
// ~nm3SetLive.value(\tone, 0.8); // darken every sounding voice
// ~nm3SetLive.value(\speed, 0.2); // fast timbre changes
// ~nm3ResetLive.value;      // neutral live overlay
// ~nm3SetMasterPan.value(0); // independent master pan offset
// ~nm3Stop.value;

// ~nm3ControlReport.value; // Print owners/effective gravity and selected voices
// ~nm3OpenAmbient.value;  // Open ambient, release and chord-root options
// ~nm3OpenMod.value;      // Open live modulation: PWM, vibrato, filter, tremolo, ring
// ~nm3SetAmbient.value(\release, 180);  // 3-minute release for all + future voices
// ~nm3SetAmbient.value(\breathDepth, 0.15);  // gentle level breathing
// ~nm3SetAmbient.value(\spectralDepth, 0.25); // subtle evolving brightness
// ~nm3SetRoot.value(7);  // change root to G with selected root behavior
