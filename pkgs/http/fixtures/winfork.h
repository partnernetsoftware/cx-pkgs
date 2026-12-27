/* Windows has no fork.  A fixture peer runs there as a session child (tk_session), and the sockets
   it would have inherited are handed to it over a loopback control connection (sys.fdpass).
   Include after the test modules; needs sys.fdpass, sysx.net and testx.check.

   w_start(name, value, socks, n, fds): starts entry NAME, tells it VALUE and hands it the N sockets
   in SOCKS, returning when the child holds them (the caller may then close its own).
   w_take(payload, &value, socks, n): the child's side; 0, or -1. */
static int w_start(const char *name, int value, const int *socks, int n, int fds[2]) {
    char msg[64], ack = 0;
    int ctl = sy_tcp_listen(0, 1), c = -1, pid = -1, i, ok = 0;
    if (ctl < 0) return -1;
    if (!cx_fmt(msg, sizeof msg, "%d %d", sy_tcp_port(ctl), value))
        pid = tk_session_start(name, msg, (long)strlen(msg), fds);
    if (pid > 0) c = sy_tcp_accept(ctl, 8000);
    if (c >= 0) {
        for (i = 0; i < n && !sy_fd_send(c, socks[i], pid); i++) {}
        ok = i == n && sy_readable(c, 8000) == 1 && sy_recv(c, &ack, 1) == 1 && ack == '.';
        sy_close(c);
    }
    sy_close(ctl);
    return ok ? pid : -1;
}

static int w_take(const char *payload, int *value, int *socks, int n) {
    char *end;
    int port = (int)strtol(payload, &end, 10), c, i;
    if (*end != ' ') return -1;
    *value = (int)strtol(end + 1, 0, 10);
    c = sy_tcp_connect(port);
    if (c < 0) return -1;
    for (i = 0; i < n; i++)
        if ((socks[i] = sy_fd_recv(c)) < 0) return -1;
    i = sy_send_all(c, ".", 1);
    sy_close(c);
    return i ? -1 : 0;
}

/* sy_write_all and sy_read_full do not take a socket on Windows; the fixtures use them on one. */
static int w_write_all(int fd, const void *p, long n) {
    return fd >= 0x40000000 ? sy_send_all(fd, p, n) : sy_write_all(fd, p, n);
}
static int w_read_full(int fd, void *p, long n) {
    long off = 0, r;
    if (fd < 0x40000000) return sy_read_full(fd, p, n);
    while (off < n) {
        r = sy_recv(fd, (char *)p + off, n - off);
        if (r <= 0) return -1;
        off += r;
    }
    return 0;
}
#define sy_write_all(fd, p, n) w_write_all((fd), (p), (n))
#define sy_read_full(fd, p, n) w_read_full((fd), (p), (n))
