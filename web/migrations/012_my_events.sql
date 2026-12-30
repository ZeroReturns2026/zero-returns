-- A bookmark is private to the account. Reissuing a player link invalidates it.
CREATE TABLE IF NOT EXISTS club_bookmarks (
 uid integer NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 token uuid NOT NULL,
 PRIMARY KEY(uid,token)
);
