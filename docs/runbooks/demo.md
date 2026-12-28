# Demo Server

Use this runbook to prepare, deploy, reset, check, roll back and stop the public
demo at `https://detent.org`. The demo has known logins, and it resets to the seed
state every night at 03:00 UTC. That state holds the example processes and the
logins listed below. A visitor can change or break anything, because the reset
undoes it.

Three containers share one Podman pod: Postgres, the engine and Caddy. Caddy is
the reverse proxy that ends TLS. Quadlet units describe the pod and its
containers. Podman turns each unit into a systemd service.

`docs/runbooks/deployment.md` explains each engine variable. The first deploy
copies the demo's values from `deploy/demo/engine.env.example`, and this runbook
restates none of them.

## SSH without a lockout

The host's network drops port 22 for about five minutes after a few SSH
connections in quick succession. A deploy and two or three checks are enough.

- Put several commands into one `ssh` call or one session.
- After a deploy, wait a minute before the next `ssh`.
- When the port stays closed, wait it out.

The deploy script shares one connection for that reason.

## Server preparation

Before you start, point the A and AAAA records of `detent.org` at the server.
Caddy needs them to get the certificate. `www.detent.org` has no record.

The server runs Debian 13 with 1 vCPU, 2 GB of RAM and a 20 GB disk. The image's
admin account is `debian`, with passwordless sudo. Run steps 1 to 6 as root
(`sudo -i`) on the server. Every later section starts on the developer machine. It
reaches the server over SSH as `detent`, the service account that step 2 adds.

1. Upgrade the system and install the packages:

   ```sh
   apt update && apt full-upgrade -y
   apt install -y sudo podman passt uidmap fuse-overlayfs dbus-user-session git ufw unattended-upgrades
   podman --version
   ```

   The version is 5.4.x.

2. Add the service account. It has no sudo, holds the same SSH key and
   lingers:

   ```sh
   adduser detent
   mkdir -p ~detent/.ssh
   cp ~debian/.ssh/authorized_keys ~detent/.ssh/
   chown -R detent:detent ~detent/.ssh
   chmod 700 ~detent/.ssh && chmod 600 ~detent/.ssh/authorized_keys
   loginctl enable-linger detent
   ```

   A non-interactive `ssh detent@... systemctl --user` needs three parts.
   Lingering keeps the user manager running. The `pam_systemd` module and the
   `dbus-user-session` package give the session a user bus.

3. Let a rootless container bind ports 80 and 443, and open the firewall:

   ```sh
   echo 'net.ipv4.ip_unprivileged_port_start=80' > /etc/sysctl.d/90-rootless-ports.conf
   sysctl --system
   ufw allow OpenSSH
   ufw allow 80,443/tcp
   ufw enable
   ```

4. Harden SSH. Do this only after `ssh debian@<ip>` and `ssh detent@<ip>` both
   work in a second terminal:

   ```sh
   printf 'PermitRootLogin no\nPasswordAuthentication no\n' > /etc/ssh/sshd_config.d/10-hardening.conf
   systemctl reload ssh
   ```

5. Enable security updates:

   ```sh
   dpkg-reconfigure -plow unattended-upgrades
   ```

6. Add a 2 GB swap file, since the server has 2 GB of RAM:

   ```sh
   fallocate -l 2G /swapfile
   chmod 600 /swapfile
   mkswap /swapfile
   swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   echo 'vm.swappiness=10' > /etc/sysctl.d/90-swappiness.conf
   sysctl --system
   swapon --show; free -h
   ```

## First deploy

The server builds the engine image. It needs outbound HTTPS to GitHub, the npm
registry and Docker Hub.

Run this on the developer machine, from a clean tree with a pushed commit
checked out. The machine needs `git` and SSH access to the server as `detent`:

```sh
sh scripts/deploy-demo.sh detent@detent.org
```

The script refuses a dirty tree and ignores `VERSION`. It also refuses a commit
that no branch on `origin` contains, before it contacts the server. On the first run
the server clones `https://github.com/Detent-Labs/detent.git` into
`~/detent/repo`. Each deploy fetches there, checks out the pushed commit and
builds the engine image on the server. No image crosses the network. The
server copies `deploy/demo/` from the same checkout.

The build loads the single vCPU while the demo keeps running. A cold build took
39 s on 2026-10-29. On the first start, Caddy can take a minute to get the
certificate.

Two marker files steer the script. A missing `~/.config/detent/engine.env` means the
secrets do not exist yet. A missing `~/.config/detent/seeded` means the demo is
not seeded.

When `engine.env` is missing, the script runs `setup.sh`. That script writes
the two secret files with mode 600 and enables the nightly reset timer.

Next the script checks the unit files with the server's Quadlet generator, then
pulls the Postgres and Caddy images. Then it reloads systemd and restarts the pod
and its three containers.

A bad unit file aborts the deploy at that check, and the demo keeps running. The
new unit files are already in place, so the next reboot would read them. Deploy a
working commit before that.

When `seeded` is missing, the script runs `reset.sh`. That script writes
`seeded` as its last step. A first deploy that fails part-way therefore seeds on
the re-run.

## Later deploy

Run the same command. Both markers exist, so the script skips `setup.sh` and
`reset.sh`. The server builds the new commit, removes unused old images and
copies the files from the checkout. Then it restarts the pod and the containers.
The data stays until the next reset.

At its start the engine adds missing tables. It does not add a column to an
existing table. Wait a minute after the deploy, then check the state. When the
engine's log shows an error such as `column "..." does not exist`, run the manual
reset.

## Change an engine variable

Leave `HTTP_ACTION_ALLOWED_HOSTS`, `ALLOW_INSECURE_DEV_AUTH` and every `SMTP_*`
variable unset. The admin login is public. With those variables, any visitor could
send requests or mail from the server, or act without a login.

A later deploy leaves the server's `engine.env` as it is. Open a session with
`ssh detent@detent.org` and change the value in `~/.config/detent/engine.env`.
Then restart the engine in the same session:

```sh
systemctl --user restart detent-engine.service
```

Then check the state, because a bad value can stop the engine at its start. The
log shows the reason.

## Roll back to an earlier commit

Choose a commit from 2026-10-30 or later that is on `origin`. An older commit
carries another version of the deploy script, or none.

The commit hook leaves `VERSION` modified, and Git can then refuse the switch. The
first command discards that change. Run all three on the developer machine:

```sh
git checkout -- VERSION
git switch --detach <commit>
sh scripts/deploy-demo.sh detent@detent.org
```

The database keeps the tables of the newer commit, and the older engine may not
work with them. Wait a minute, then run the manual reset below.

### Return to the newest commit

```sh
git switch main
git pull --ff-only
sh scripts/deploy-demo.sh detent@detent.org
```

The tables now come from the older commit, so wait a minute and run the manual
reset again.

## Manual reset

The reset deletes everything visitors entered. It drops the database, starts the
engine again and seeds it:

```sh
ssh detent@detent.org 'sh ~/detent/reset.sh'
```

When the reset fails, run it again. A new deploy does not seed the demo.

The message `Postgres did not accept connections within 120 s` has two causes. If
somebody stopped the demo, start it again as "Start it again" shows. If the demo
runs, follow "When Postgres no longer starts".

The message `/readyz did not answer within 120 s` means that the engine does not
start. The database is empty by then. The section "Check the state" shows how to
read the engine's log. Fix the cause that the log names. After the engine starts
again, repeat the reset.

## Repair a defaced demo

A visitor who changes a password locks that login for the other visitors. A
visitor with the admin login can do worse. That login can disable or re-password
every demo account within a minute. It can also override interface wording with
`PUT /admin/ui-strings`, and the public login page shows that text.

Each effect lasts until the next reset. Run the manual reset to undo it at once.

## Check the state

One call shows the pod, the containers, the reset timer and the engine's log:

```sh
ssh detent@detent.org '
  systemctl --user status detent-demo-pod.service
  podman ps
  systemctl --user list-timers detent-demo-reset.timer
  journalctl --user -u detent-engine.service -n 50
'
```

A healthy demo shows this:

- The pod is `active (running)`.
- `podman ps` lists `detent-db`, `detent-engine` and `detent-caddy`.
- The timer list names the next run at 03:00 UTC.
- `https://detent.org/readyz` answers with status 200. An engine that restarts
  again and again can still stand in the `podman ps` list.

The log shows the engine's last 50 lines. Leave out `-n 50` to read all of it.

An empty timer list means that the nightly reset is off. Start the timer, which
can run a missed reset at once:

```sh
ssh detent@detent.org systemctl --user start detent-demo-reset.timer
```

## Known logins

`scripts/seed.ts` creates one account per `system:*` role. The script `reset.sh`
adds a superuser that holds all of them. Every account uses the password
`seed-demo-password`.

| Login | Role |
|---|---|
| `demo-superuser@example.test` | every `system:*` role |
| `demo-publish@example.test` | `system:publish` |
| `demo-cancel-any@example.test` | `system:cancel-any` |
| `demo-admin@example.test` | `system:admin` |
| `demo-developer@example.test` | `system:developer` |
| `demo-reports@example.test` | `system:reports` |
| `demo-datalists@example.test` | `system:datalists` |
| `demo-templates@example.test` | `system:templates` |
| `demo-author@example.test` | `system:author` |
| `demo-create@example.test` | `system:create` |
| `demo-owner@example.test` | `system:owner` |

## Free the disk

Uploads, drafts and form data fill the disk. A process can also hold a
`process.start` action, which starts a new case. When it starts its own process
again, the database grows with no visitor at work. Nothing watches the disk, so
check it by hand:

```sh
ssh detent@detent.org df -h
```

When the disk runs short, run the manual reset. It drops the database and frees
the space.

### When Postgres no longer starts

A full disk can leave Postgres unable to start. The reset then ends with
`Postgres did not accept connections within 120 s`. Replace the database volume
instead. Open one session on the server. Every command
of this section runs in it:

```sh
ssh detent@detent.org
```

Stop the engine and the database, then list the volumes:

```sh
systemctl --user stop detent-engine.service detent-db.service
podman volume ls
```

The list names the database volume, `systemd-detent-pgdata`. Podman builds that
name from `systemd-` and the unit name. These commands delete the volume, start
Postgres on an empty one and seed the demo:

```sh
podman volume rm systemd-detent-pgdata
systemctl --user start detent-db.service
sh ~/detent/reset.sh
```

Leave the session with `exit`.

## Stop the demo

This command stops the pod and its three containers. The data stays in its volume:

```sh
ssh detent@detent.org systemctl --user stop detent-demo-pod.service
```

Leave the reset timer running. At 03:00 UTC the reset finds no database, fails
after two minutes and changes nothing.

A reboot of the server or a deploy starts the demo again. Repeat the command
then.

### Start it again

Name the pod and each container:

```sh
ssh detent@detent.org systemctl --user start detent-demo-pod.service detent-db.service detent-engine.service detent-caddy.service
```

## Related

- `docs/runbooks/deployment.md` explains each variable.
- `deploy/demo/` holds the Quadlet units, the Caddyfile and the scripts.
