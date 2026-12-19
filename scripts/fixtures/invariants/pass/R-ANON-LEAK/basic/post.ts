function toPublicPost(p) { return p.isAnonymous ? {} : { authorId: p.authorId }; }
