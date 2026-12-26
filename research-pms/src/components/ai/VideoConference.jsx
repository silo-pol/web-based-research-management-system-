/**
 * VideoConference – Jitsi meeting launcher / embed
 * Props:
 *   projectId       {string}
 *   projectTitle    {string}
 *   canStart        {boolean} – true for advisor/examiner/admin
 *   currentUserName {string}
 *   socket          {Socket}
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Video, VideoOff, X, ExternalLink, Loader, AlertTriangle, ClipboardCheck } from 'lucide-react';
import { videoService } from '@/lib/apiService';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';

const DEFAULT_JITSI_DOMAIN = import.meta.env.VITE_JITSI_DOMAIN || 'fairmeeting.net';

function resolveJitsiDomain(room) {
  if (room?.jitsiDomain) return room.jitsiDomain;
  if (room?.jitsiUrl) {
    try {
      return new URL(room.jitsiUrl).hostname;
    } catch {
      // fall back to default
    }
  }
  return DEFAULT_JITSI_DOMAIN;
}

function JitsiFrame({ domain, roomName, displayName, jwt, directUrl, onClose }) {
  const containerRef = useRef(null);
  const apiRef = useRef(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [scriptError, setScriptError] = useState('');
  const [frameResponded, setFrameResponded] = useState(false);
  const [embedTimedOut, setEmbedTimedOut] = useState(false);

  useEffect(() => {
    setScriptError('');
    if (window.JitsiMeetExternalAPI) {
      setScriptLoaded(true);
      return;
    }

    const scriptId = `jitsi-external-api-${domain}`;
    const existing = document.getElementById(scriptId);

    setScriptLoaded(false);
    const script = existing || document.createElement('script');
    script.id = scriptId;
    script.src = `https://${domain}/external_api.js`;
    script.async = true;

    const handleLoad = () => {
      script.dataset.loaded = 'true';
      setScriptLoaded(true);
    };
    const handleError = () => {
      setScriptError(`Unable to load video conferencing from ${domain}.`);
    };

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    if (!existing) document.head.appendChild(script);

    return () => {
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
  }, [domain]);

  useEffect(() => {
    if (!scriptLoaded || !containerRef.current || !window.JitsiMeetExternalAPI) return;
    setFrameResponded(false);
    setEmbedTimedOut(false);

    if (apiRef.current) {
      try { apiRef.current.dispose(); } catch {}
    }

    const expectedOrigin = `https://${domain}`;
    const onMessage = (event) => {
      if (event.origin === expectedOrigin) {
        setFrameResponded(true);
        setEmbedTimedOut(false);
      }
    };
    window.addEventListener('message', onMessage);

    const options = {
      roomName,
      parentNode: containerRef.current,
      width: '100%',
      height: '100%',
      configOverwrite: {
        startWithAudioMuted: true,
        prejoinConfig: { enabled: true },
        enableEmailInStats: false,
      },
      interfaceConfigOverwrite: {
        SHOW_JITSI_WATERMARK: false,
        SHOW_WATERMARK_FOR_GUESTS: false,
        TOOLBAR_BUTTONS: [
          'microphone', 'camera', 'closedcaptions', 'desktop', 'fullscreen',
          'fodeviceselection', 'hangup', 'chat', 'raisehand', 'videoquality',
          'filmstrip', 'tileview',
        ],
      },
      userInfo: { displayName },
    };
    if (jwt) options.jwt = jwt;

    apiRef.current = new window.JitsiMeetExternalAPI(domain, options);
    apiRef.current.addEventListener('videoConferenceLeft', () => onClose?.());
    apiRef.current.addEventListener('readyToClose', () => onClose?.());

    const timer = window.setTimeout(() => {
      setEmbedTimedOut(true);
    }, 3500);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      try { apiRef.current?.dispose(); } catch {}
      apiRef.current = null;
    };
  }, [scriptLoaded, domain, roomName, displayName, jwt]);

  if (!window.isSecureContext) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <Video className="size-10 text-primary" />
        <div className="max-w-md space-y-1.5">
          <p className="text-base font-semibold">Open meeting in HTTPS tab for camera &amp; mic</p>
          <p className="text-sm text-muted-foreground">
            Mobile and LAN <code className="text-xs">http://</code> pages cannot share camera or microphone with an embedded frame. Tap below to open the secure HTTPS meeting room directly.
          </p>
        </div>
        <a
          href={directUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary/90"
        >
          Open Video Meeting in New Tab <ExternalLink className="size-4" />
        </a>
      </div>
    );
  }

  if (scriptError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="size-8 text-warning" />
        <p className="text-sm font-medium">{scriptError}</p>
        <a
          href={directUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
        >
          Open Meeting in New Tab <ExternalLink className="size-4" />
        </a>
      </div>
    );
  }

  if (!scriptLoaded) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader className="size-5 animate-spin" />
        <span>Loading video conference…</span>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg">
      <div ref={containerRef} className="h-full w-full" />
      {!frameResponded && embedTimedOut && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background/95 p-6 text-center backdrop-blur-sm">
          <Video className="size-10 text-primary" />
          <div className="max-w-md space-y-1.5">
            <p className="text-base font-semibold">Embedded preview blocked or still loading</p>
            <p className="text-sm text-muted-foreground">
              Built-in IDE preview panes can block third-party WebRTC frames. Open the meeting in a full browser tab (or use Chrome/Edge) to join with camera and microphone.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href={directUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
            >
              Open Video Meeting in New Tab <ExternalLink className="size-4" />
            </a>
            <Button variant="outline" size="sm" onClick={() => setEmbedTimedOut(false)}>
              Keep Waiting Here
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function VideoConference({ projectId, projectTitle, canStart, currentUserName, socket, onAttendanceCheck, children }) {
  const [modal, setModal] = useState(false); // 'start' | false
  const [topic, setTopic] = useState('');
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeRoom, setActiveRoom] = useState(null);
  const [inMeeting, setInMeeting] = useState(false);
  const [inviteRoom, setInviteRoom] = useState(null);

  // Listen for incoming meeting invites via socket
  useEffect(() => {
    if (!socket) return;
    const handleInvite = (data) => {
      const room = data?.room || data;
      const pid = data?.project?.id || room?.projectId || data?.projectId;
      if (pid === projectId && room?.roomName) {
        setInviteRoom(room);
        setActiveRoom(room);
      }
    };
    const handleEnded = (data) => {
      if (data?.projectId === projectId) {
        setActiveRoom((prev) => (!data?.roomId || prev?.id === data.roomId ? null : prev));
        setInviteRoom((prev) => (!data?.roomId || prev?.id === data.roomId ? null : prev));
      }
    };
    socket.on('meeting-invite', handleInvite);
    socket.on('meeting_invite', handleInvite);
    socket.on('meeting-ended', handleEnded);
    return () => {
      socket.off('meeting-invite', handleInvite);
      socket.off('meeting_invite', handleInvite);
      socket.off('meeting-ended', handleEnded);
    };
  }, [socket, projectId]);

  // Check for active room on mount / project change + periodic/focus sync
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setActiveRoom(null);
    setInviteRoom(null);

    const checkActive = () => {
      videoService.getActiveRoom(projectId).then((res) => {
        if (cancelled || !res.ok) return;
        const rooms = Array.isArray(res.data) ? res.data : (res.data?.rooms || []);
        const active = rooms.find((r) => r.status === 'active' || r.status === 'scheduled') || null;
        setActiveRoom((prev) => {
          if (prev?.id === active?.id && prev?.status === active?.status) return prev;
          return active;
        });
        if (!active) setInviteRoom(null);
      });
    };

    checkActive();
    const timer = window.setInterval(checkActive, 10000);
    window.addEventListener('focus', checkActive);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', checkActive);
    };
  }, [projectId]);

  const startMeeting = async () => {
    if (!topic.trim()) return;
    setStarting(true);
    setErrorMsg('');
    const res = await videoService.createRoom(projectId, topic.trim());
    setStarting(false);
    if (res.ok) {
      const room = res.data?.room || res.data;
      const merged = {
        ...room,
        jitsiDomain: res.data?.jitsiDomain || room?.jitsiDomain,
        jitsiUrl: res.data?.jitsiUrl || room?.jitsiUrl,
        token: res.data?.token || room?.token,
      };
      setActiveRoom(merged);
      setModal(false);
      setInMeeting(true);
    } else {
      setErrorMsg(res.error || 'Could not start the video meeting.');
    }
  };

  const joinMeeting = async (room) => {
    const target = room || activeRoom || inviteRoom;
    if (!target) return;
    let joined = target;
    if (target.id) {
      const res = await videoService.joinRoom(target.id);
      if (res.ok) {
        joined = {
          ...target,
          jitsiDomain: res.data?.jitsiDomain || target.jitsiDomain,
          jitsiUrl: res.data?.jitsiUrl || target.jitsiUrl,
          token: res.data?.token || target.token,
        };
      }
    }
    setActiveRoom(joined);
    setInviteRoom(null);
    setInMeeting(true);
  };

  const leaveMeeting = () => {
    setInMeeting(false);
  };

  const endMeetingForAll = async () => {
    if (activeRoom?.id && canStart) {
      await videoService.endRoom(activeRoom.id).catch(() => {});
    }
    setInMeeting(false);
    setActiveRoom(null);
    setInviteRoom(null);
  };

  const domain = resolveJitsiDomain(activeRoom);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {/* Incoming invite banner */}
        {inviteRoom && (
          <div className="flex w-full items-center gap-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm">
            <Video className="size-4 shrink-0 text-primary" />
            <span className="flex-1 font-medium text-primary">
              Meeting started: {inviteRoom.topic || 'Video call'}
            </span>
            <Button size="sm" onClick={() => joinMeeting(inviteRoom)}>Join Now</Button>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setInviteRoom(null)}
              aria-label="Dismiss invite"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {canStart && !activeRoom && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={Video}
            onClick={() => { setModal('start'); setTopic(''); setErrorMsg(''); }}
          >
            Start Video Meeting
          </Button>
        )}

        {activeRoom && (!inviteRoom || inviteRoom.id !== activeRoom.id) && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={Video}
              onClick={() => joinMeeting(activeRoom)}
            >
              Join Active Meeting{activeRoom.topic ? `: ${activeRoom.topic}` : ''}
            </Button>
            {canStart && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={VideoOff}
                onClick={endMeetingForAll}
              >
                End Meeting
              </Button>
            )}
          </>
        )}

        {/* Attendance Check / Set Meeting Schedule, beside Start Video Meeting */}
        {children}
      </div>

      {/* Start meeting modal */}
      <Modal
        open={modal === 'start'}
        onClose={() => setModal(false)}
        title="Start Video Meeting"
      >
        <div className="space-y-4 p-4">
          <Field label="Meeting topic" htmlFor="meeting-topic" required>
            <Input
              id="meeting-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Proposal review, Progress check"
              autoFocus
            />
          </Field>
          {errorMsg && <p className="text-sm text-danger">{errorMsg}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModal(false)}>Cancel</Button>
            <Button
              leftIcon={Video}
              loading={starting}
              disabled={!topic.trim() || starting}
              onClick={startMeeting}
            >
              Start Meeting
            </Button>
          </div>
        </div>
      </Modal>

      {/* Full-screen meeting overlay rendered via Portal */}
      {inMeeting && activeRoom?.roomName && createPortal(
        <div className="fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
            <div className="flex items-center gap-2">
              <Video className="size-5 text-primary" />
              <div>
                <p className="text-sm font-semibold">{activeRoom.topic || 'Video Meeting'}</p>
                <p className="text-xs text-muted-foreground">{projectTitle}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canStart && onAttendanceCheck && (
                <Button type="button" variant="outline" size="sm" leftIcon={ClipboardCheck} onClick={onAttendanceCheck} aria-label="Attendance check">
                  Attendance Check
                </Button>
              )}
              <a
                href={`https://${domain}/${activeRoom.roomName}#config.startWithAudioMuted=true&userInfo.displayName=${encodeURIComponent(JSON.stringify(currentUserName || 'Participant'))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-primary hover:bg-muted"
              >
                Open in New Tab <ExternalLink className="size-3" />
              </a>
              <Button variant="outline" size="sm" onClick={leaveMeeting}>
                Leave
              </Button>
              {canStart && (
                <Button variant="danger" size="sm" leftIcon={VideoOff} onClick={endMeetingForAll}>
                  End Meeting
                </Button>
              )}
            </div>
          </div>
          <div className="flex-1 p-2">
            <JitsiFrame
              domain={domain}
              roomName={activeRoom.roomName}
              displayName={currentUserName || 'Participant'}
              jwt={activeRoom.token}
              directUrl={`https://${domain}/${activeRoom.roomName}#config.startWithAudioMuted=true&userInfo.displayName=${encodeURIComponent(JSON.stringify(currentUserName || 'Participant'))}`}
              onClose={leaveMeeting}
            />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
