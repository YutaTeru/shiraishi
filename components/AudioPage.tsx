// Path: components/AudioPage.tsx
import React, { useEffect, useRef, useState } from 'react';
import { BackArrowIcon } from '../constants';

interface AudioPageProps {
  onBack: () => void;
}

type Track =
  | { id: number; title: string; kind: 'audio'; src: string }
  | { id: number; title: string; kind: 'embed'; embedSrc: string; pageUrl?: string };

const STORAGE_KEY = 'audioTracks.v1';

const defaultTracks: Track[] = [
  { id: 1, title: "Track 1: Basic Greetings", kind: 'audio', src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3" },
  { id: 2, title: "Track 2: At the Restaurant", kind: 'audio', src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3" },
  { id: 3, title: "Track 3: Asking for Directions", kind: 'audio', src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3" },
];

const AudioPage: React.FC<AudioPageProps> = ({ onBack }) => {
  const [tracks, setTracks] = useState<Track[]>(defaultTracks);
  const [input, setInput] = useState('');
  const [nextId, setNextId] = useState(100);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  // audio element refs: map track.id -> HTMLAudioElement | null
  const audioRefs = useRef<Record<number, HTMLAudioElement | null>>({});
  // which track is currently playing (id), used for UI
  const [playingId, setPlayingId] = useState<number | null>(null);

  // 初期化（localStorage からロード）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Track[];
        if (Array.isArray(parsed) && parsed.length) {
          setTracks(parsed);
          const maxId = parsed.reduce((m, t) => Math.max(m, t.id), 0);
          setNextId(maxId + 1);
        }
      }
    } catch (_) {
      // 無視してデフォルトを使う
    }
  }, []);

  // 変更があれば自動保存（オートセーブ）
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
      setSavedAt(new Date().toLocaleTimeString());
    } catch (_) {}
  }, [tracks]);

  function handleSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
      setSavedAt(new Date().toLocaleTimeString());
      alert('保存しました！');
    } catch (e) {
      alert('保存に失敗しました…（ブラウザの設定をご確認ください）');
    }
  }

  function handleClear() {
    if (!confirm('保存済みのリストを全部削除します。よろしいですか？')) return;
    setTracks([]);
    setNextId(100);
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
  }

  // Vocaroo parse / mp3 判断
  function parseVocaroo(inputText: string): (Track & Partial<{ pageUrl: string }>) | null {
    const srcMatch = inputText.match(/src=(?:"|')([^"']+)(?:"|')/i);
    if (srcMatch) {
      return { id: -1, title: 'embed', kind: 'embed', embedSrc: srcMatch[1].trim() };
    }
    const idMatch = inputText.match(/(?:vocaroo\.com\/(?:embed\/)?|voca\.ro\/)([A-Za-z0-9]+)/i);
    if (idMatch) {
      const id = idMatch[1];
      const embedSrc = `https://vocaroo.com/embed/${id}?autoplay=0`;
      const pageUrl = `https://voca.ro/${id}`;
      return { id: -1, title: `Vocaroo ${id}`, kind: 'embed', embedSrc, pageUrl };
    }
    const audioMatch = inputText.match(/https?:\/\/\S+\.(mp3|ogg|wav|m4a)(\?\S*)?/i);
    if (audioMatch) {
      return { id: -1, title: 'external-audio', kind: 'audio', src: audioMatch[0] };
    }
    return null;
  }

  function handleAdd() {
    const raw = input.trim();
    if (!raw) return;
    const parsed = parseVocaroo(raw);
    if (!parsed) {
      const fallback: Track = { id: nextId, title: `External link ${nextId}`, kind: 'audio', src: raw };
      setTracks(t => [...t, fallback]);
      setNextId(n => n + 1);
      setInput('');
      return;
    }
    if (parsed.kind === 'embed') {
      const newTrack: Track = {
        id: nextId,
        title: parsed.title || `Vocaroo ${nextId}`,
        kind: 'embed',
        embedSrc: (parsed as any).embedSrc,
        pageUrl: (parsed as any).pageUrl,
      };
      setTracks(t => [...t, newTrack]);
    } else {
      const newTrack: Track = {
        id: nextId,
        title: parsed.title || `External audio ${nextId}`,
        kind: 'audio',
        src: (parsed as any).src,
      };
      setTracks(t => [...t, newTrack]);
    }
    setNextId(n => n + 1);
    setInput('');
  }

  function handleRemove(id: number) {
    // 再生中なら停止
    const a = audioRefs.current[id];
    if (a) {
      try { a.pause(); a.currentTime = 0; } catch (_) {}
    }
    setTracks(t => t.filter(x => x.id !== id));
    if (playingId === id) setPlayingId(null);
  }

  // ---------- プレーヤー制御 ----------
  const play = async (id: number) => {
    const a = audioRefs.current[id];
    if (!a) return;
    try {
      await a.play();
      setPlayingId(id);
    } catch (e) {
      // 自動再生ポリシーで失敗する場合がある
      console.warn('play failed', e);
      alert('自動再生がブロックされました。画面上で再生ボタンを押してください。');
    }
  };

  const pause = (id: number) => {
    const a = audioRefs.current[id];
    if (!a) return;
    a.pause();
    if (playingId === id) setPlayingId(null);
  };

  const stop = (id: number) => {
    const a = audioRefs.current[id];
    if (!a) return;
    a.pause();
    try { a.currentTime = 0; } catch (_) {}
    if (playingId === id) setPlayingId(null);
  };

  const seekBy = (id: number, deltaSeconds: number) => {
    const a = audioRefs.current[id];
    if (!a) return;
    try {
      let t = a.currentTime + deltaSeconds;
      if (t < 0) t = 0;
      const dur = a.duration;
      if (!isNaN(dur)) t = Math.min(t, dur);
      a.currentTime = t;
    } catch (e) {
      console.warn('seek failed', e);
    }
  };

  // 再生終了時の処理（playingId をクリア）
  const onEnded = (id: number) => {
    if (playingId === id) setPlayingId(null);
  };

  // -------------------------------------

  return (
    <div className="max-w-4xl mx-auto">
      <button
        onClick={onBack}
        className="inline-flex items-center px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-300 transition-colors duration-200 mb-8 shadow-sm"
      >
        {BackArrowIcon}
        Back to Home
      </button>

      <div className="bg-white p-8 rounded-xl shadow-lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-3xl font-bold text-slate-900">Audio Materials</h2>
          <div className="flex items-center gap-2">
            <button onClick={handleSave} className="px-3 py-2 text-sm bg-slate-800 text-white rounded">保存</button>
            <button onClick={handleClear} className="px-3 py-2 text-sm bg-red-50 text-red-700 rounded border border-red-200">全部消す</button>
          </div>
        </div>

        <p className="text-xs text-slate-500 mb-6">
          ※ 自動保存 されています。{savedAt ? ` 最終保存: ${savedAt}` : ''}
        </p>

        <div className="mb-6">
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Vocaroo の iframe HTML / voca.ro の URL / mp3 の URL を貼ってください
          </label>
          <div className="flex gap-2">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="例: <iframe src='https://vocaroo.com/embed/1bY3EMrkh9Hw?autoplay=0'></iframe> または https://voca.ro/1bY3EMrkh9Hw"
              className="flex-1 border p-2 rounded"
            />
            <button onClick={handleAdd} className="px-4 py-2 bg-slate-800 text-white rounded">追加</button>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            ※ iframe 埋め込みが最も確実。mp3直リンクは CORS の影響で再生できない場合があります。
          </p>
        </div>

        <div className="space-y-6">
          {tracks.map(track => (
            <div key={track.id} className="p-4 border rounded-lg bg-slate-50 relative">
              <div className="flex justify-between items-start">
                <h3 className="text-xl font-semibold text-slate-800 mb-3">{track.title}</h3>
                <div className="flex gap-2">
                  <button onClick={() => handleRemove(track.id)} className="text-sm text-red-600 hover:underline">削除</button>
                </div>
              </div>

              {track.kind === 'audio' && (
                <div className="space-y-2">
                  {/* ネイティブ audio 要素 */}
                  <audio
                    ref={el => { audioRefs.current[track.id] = el; }}
                    src={track.src}
                    onEnded={() => onEnded(track.id)}
                    className="w-full"
                    controls={false}
                  />

                  {/* カスタムコントロール */}
                  <div className="flex items-center gap-2">
                    <button onClick={() => play(track.id)} className="px-3 py-1 bg-green-600 text-white rounded text-sm">再生</button>
                    <button onClick={() => pause(track.id)} className="px-3 py-1 bg-yellow-400 text-black rounded text-sm">一時停止</button>
                    <button onClick={() => stop(track.id)} className="px-3 py-1 bg-gray-200 text-black rounded text-sm">停止</button>
                    <button onClick={() => seekBy(track.id, -3)} className="px-3 py-1 bg-slate-100 text-black rounded text-sm">◀︎ 3秒戻し</button>
                    <button onClick={() => seekBy(track.id, 3)} className="px-3 py-1 bg-slate-100 text-black rounded text-sm">3秒送り ▶︎</button>
                    {/* 小さな状態表示 */}
                    <span className="text-sm text-slate-600 ml-2">{playingId === track.id ? '再生中' : '停止'}</span>
                  </div>
                </div>
              )}

              {track.kind === 'embed' && (
                <div>
                  <div style={{ width: '100%', maxWidth: 640 }}>
                    <iframe
                      title={`vocaroo-${track.id}`}
                      src={track.embedSrc}
                      width="100%"
                      height={96}
                      frameBorder={0}
                      allow="autoplay"
                      sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    注: この埋め込みは iframe (外部サイト) のため、上のカスタムコントロールは使えません。iframe 内の再生ボタンで操作してください。
                  </p>
                  {track.pageUrl && (
                    <div className="mt-2">
                      <a href={track.pageUrl} target="_blank" rel="noreferrer" className="text-sm text-slate-600 underline">
                        Vocarooページを開く
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AudioPage;
