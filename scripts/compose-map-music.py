"""Render the three original map scores with Python, NumPy and ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np

SR = 32000
OUT = Path(__file__).resolve().parents[1] / 'public/audio'
TAU = 2 * np.pi
rng = np.random.default_rng(208)

# Each character is an eighth note. Digits are scale degrees, a/b/c the
# upper octave, - sustains and . rests. Each line is an eight-bar phrase.
river = [
    '3-5-6- 5--32- 1--23- 2---.. 3-56a- b-a-65 3--52- 1---..',
    '..235- 6--a65 3-2-1- 2---.. 5-6-ab c--ba- 65-32- 5---..',
    'a---b- c-b-a- 6--5-3 5---.. 6-a65- 3--21- 2-35-2 1---..',
    '3-5-6- 5--32- 1-23-5 2---.. 3-56a- b--a65 3-2--- 1-----',
]
passage = [
    '1---..35 6--5--3- 2---1-2- 3-----.. 5--6a--- 6-5-3--- 2---3-2- 1-----..',
    '..1-2-3- 5---3-5- 6--a--65 3-----.. 2-3-5--6 5---2-3- 1---2--- 1-------',
    '6---a-b- c---b-a- 6--5--6- a-----.. b--a6-5- 3---5-3- 2-3-2--- 1-----..',
    '1---..35 6--5--3- 2---1-2- 3-----.. 5---6-a- 6--53--- 2-----.. 1-------',
]
moon = [
    '....5--6 a-----.. ..65-3-- 2-----.. ..3--52- 1------- ....2-3- 5-----..',
    '6---5-3- 2-----.. 1--23--- 5-----.. ....6-a- b---a-6- 5--32--- 1-------',
    '..a--bc- b-----a- 6---5--- 3-----.. ..2-3-5- 6---5-3- 2-----.. 1-------',
    '....5--6 a-----.. ..65-3-- 2-----.. ..3--52- 1------- ........ ........',
]


def voice(kind, midi, duration):
    t = np.arange(round(SR * duration)) / SR
    freq = 440 * 2 ** ((midi - 69) / 12)
    phase = TAU * freq * t
    if kind == 'drum':
        y = np.sin(TAU * (68*t - 2.2*np.exp(-28*t))) * np.exp(-6*t)
        y += rng.normal(size=len(t)) * .07 * np.exp(-70*t)
        attack = .003
    elif kind in ('silk', 'lute', 'bell'):
        attack = .002
        partials, decay = {
            'silk': ([1,.56,.31,.12,.21,.08,.04], 1.45),
            'lute': ([.86,.76,.42,.39,.12,.2,.09,.08], 3.6),
            'bell': ([1,.15,.06,.13], .95),
        }[kind]
        y = sum(a * np.sin(phase * k * (1 + .00014*k*k) + .15*k)
                * np.exp(-t*decay*(.65+.24*k)) for k,a in enumerate(partials,1))
        y += .24*np.sin(phase*1.002)*np.exp(-t*decay)
    elif kind == 'wind':
        attack = .067
        vibrato = np.sin(TAU*rng.uniform(4.5,5.3)*t) * np.minimum(t*1.9,1)
        p = phase + .33*vibrato + TAU*freq*.0015*np.exp(-t/.041)
        air = np.convolve(rng.normal(size=len(t)), np.ones(7)/7, 'same')
        y = (np.sin(p)+.21*np.sin(2*p)+.095*np.sin(3*p)+.064*air)
        y *= (.62+.38*np.sin(np.pi*t/duration))*(1+.04*vibrato)
    else:
        attack = .35
        y = np.zeros_like(t)
        for detune in [-.004,0,.004]:
            p = phase*(1+detune)+.18*np.sin(TAU*rng.uniform(4,5)*t)+rng.uniform(-1,1)
            y += sum(np.sin(k*p)/k**1.65 for k in range(1,7))/3
        y *= np.sin(np.pi*t/duration)**.64
    return y * np.minimum(1,t/attack) * np.minimum(1,(duration-t)/min(.14,duration*.22))


def render(name, score, bpm, tonic, scale, bass):
    bars = ' '.join(score).split()
    width = len(bars[0])
    step = 30/bpm
    length = len(bars)*width*step
    mix = np.zeros((round((length+4)*SR),2))
    notes = dict(zip('1234567abc', scale+[12,12+scale[1],12+scale[2]]))

    def play(kind, offset, pitch, gain, pan, duration=2):
        start = max(0,round((offset*step+rng.uniform(-.013,.013))*SR))
        y = voice(kind,tonic+pitch,duration)*gain*rng.uniform(.91,1.07)
        mix[start:start+len(y)] += y[:,None]*np.sqrt([(1-pan)/2,(1+pan)/2])

    for i, bar in enumerate(bars):
        assert len(bar)==width, bar
        pos = i*width
        root = bass[i%len(bass)]-12
        section = i//8
        last = i==31
        play('bow',pos,root-12,.38,-.12,width*step+.55)
        play('bow',pos,root+7,.21,.35,width*step+.75)
        play('silk',pos,root,.55,-.31,2.9)
        if score is river:
            lead = ['wind','silk','wind','wind'][section]
            for j, pitch in enumerate([7,12,19,12,7]):
                if not last and (j!=2 or i%2):
                    play('silk',pos+j+1,root+pitch,.23,-.46)
            if i%4==3 and not last:
                for j,n in enumerate([0,2,4,7]):
                    play('bell',pos+4+j/2,n+12,.095,.5)
        elif score is passage:
            lead = ['lute','wind','wind','lute'][section]
            if not last:
                for j in ([0,5] if section!=2 else [0,3,5,7]):
                    play('drum',pos+j,0,.43 if not j else .18,0,.8)
                for j in ([2,3,6] if i%2 else [1.5,3,4,6,7]):
                    play('lute',pos+j,root+(7 if j<4 else 12),.31,-.45,1.2)
            if section in [0,3]:
                play('bow',pos,notes[bar[0]] if bar[0].isdigit() else 0,.24,.26,width*step)
        else:
            lead = ['silk','wind','silk','wind'][section]
            if i%2==0:
                play('bell',pos,root+24,.14,.55,3.7)
            if not last:
                play('silk',pos+3,root+7,.29,-.5,3)
                if i%2:
                    play('silk',pos+6,root+12,.23,-.4,2.5)
        for j,ch in enumerate(bar):
            if ch not in notes:
                continue
            count = 1
            while j+count<width and bar[j+count]=='-':
                count += 1
            duration = count*step*.98 if lead=='wind' else min(3,count*step+1.25)
            play(lead,pos+j,notes[ch],.42 if lead=='wind' else .68,.16,duration)
            if lead=='lute' and count>=4:
                for k in range(1,count*2-1):
                    play('lute',pos+j+k/2,notes[ch],.23,.21,.65)

    # Stereo room responses with different early reflections and diffuse tails.
    t = np.arange(SR*3)/SR
    n = len(mix)+len(t)
    source = np.fft.rfft(mix.mean(axis=1),n)
    for channel in range(2):
        room = rng.normal(size=len(t))*np.exp(-t*2.65)*.004
        room[t<.032] = 0
        for delay in [.051,.093,.147,.244]:
            room[round(SR*(delay+.009*channel))] += .12
        mix[:,channel] += np.fft.irfft(source*np.fft.rfft(room,n),n)[:len(mix)]
    mix = mix[:round((length+1.5)*SR)]
    mix[-2*SR:] *= np.linspace(1,0,2*SR)[:,None]
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2',
                    '-i','pipe:0','-af','loudnorm=I=-21:TP=-2:LRA=9','-ar','44100',
                    '-b:a','160k',str(OUT/name)],input=mix.astype('<f4').tobytes(),check=True)


render('spring-ferry.mp3',river,72,62,[0,2,4,5,7,9,11],[0,7,9,7,5,9,7,0])
render('northern-pass.mp3',passage,88,57,[0,3,5,7,7,10,10],[0,-2,-5,0,-2,-4,-5,0])
render('moonlit-court.mp3',moon,64,60,[0,2,3,5,7,10,10],[0,-2,3,-5,-4,0,-5,0])
