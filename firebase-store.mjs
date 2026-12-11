const chunkBytes = 700000;
const feedSize = 60;
const ownerBatchSize = 30;

export function createFirebaseStore(db) {
  const libraries = db.collection('segnalibroLibraries');
  const posts = db.collection('segnalibroPosts');
  const postLimits = db.collection('segnalibroPostLimits');
  const follows = db.collection('segnalibroFollows');

  const chunks = (library, count) => Array.from({length:count}, (_, index) => library.collection('segnalibroLibraryChunks').doc(String(index)));
  const following = owner => follows.doc(owner).collection('profiles');
  const reaction = (post, owner) => post.collection('reactions').doc(owner);

  async function readPayload(transaction, snapshot) {
    if (!snapshot.exists) return null;
    const {revision, parts} = snapshot.data();
    const partsData = await transaction.getAll(...chunks(snapshot.ref,parts));
    const serialized = Buffer.concat(partsData.map(part => part.get('payload'))).toString('utf8');
    return {version:revision,data:JSON.parse(serialized)};
  }

  async function readLibrary(owner) {
    return db.runTransaction(async transaction => readPayload(transaction, await transaction.get(libraries.doc(owner))),{readOnly:true});
  }

  async function saveLibrary(owner, version, data) {
    const library = libraries.doc(owner);
    const serialized = Buffer.from(JSON.stringify(data));
    const nextParts = Math.ceil(serialized.length / chunkBytes);
    return db.runTransaction(async transaction => {
      const current = await transaction.get(library);
      const revision = current.exists ? current.get('revision') : 0;
      if (revision !== version) return {saved:false,current:await readPayload(transaction,current)};
      const previousParts = current.exists ? current.get('parts') : 0;
      transaction.set(library,{revision:version + 1,parts:nextParts});
      for (const [index, reference] of chunks(library,nextParts).entries()) {
        transaction.set(reference,{payload:serialized.subarray(index * chunkBytes,(index + 1) * chunkBytes)});
      }
      for (const reference of chunks(library,previousParts).slice(nextParts)) transaction.delete(reference);
      return {saved:true,version:version + 1};
    });
  }

  async function createPost(owner, post) {
    const gate = postLimits.doc(owner);
    const reference = posts.doc(post.id);
    return db.runTransaction(async transaction => {
      const saved = await transaction.get(gate);
      const from = post.at - 86400000;
      const times = (saved.exists ? saved.get('times') : []).filter(time => time >= from);
      if (times.length >= 20) return false;
      transaction.set(gate,{times:[...times,post.at]});
      transaction.create(reference,{...post,owner,likes:0});
      return true;
    });
  }

  async function readFeed(owner, onlyFollowing) {
    const followCollection = following(owner);
    let rows;
    if (onlyFollowing) {
      const people = (await followCollection.get()).docs.map(person => person.id);
      const batches = [];
      for (let index = 0; index < people.length; index += ownerBatchSize) {
        batches.push(posts.where('owner','in',people.slice(index,index + ownerBatchSize)).orderBy('at','desc').limit(feedSize).get());
      }
      const pages = await Promise.all(batches);
      rows = pages.flatMap(page => page.docs)
        .sort((a,b) => b.get('at') - a.get('at') || b.id.localeCompare(a.id)).slice(0,feedSize);
    } else rows = (await posts.orderBy('at','desc').limit(feedSize).get()).docs;
    if (!rows.length) return [];

    const profiles = [...new Set(rows.map(post => post.get('owner')))];
    const markers = await db.getAll(...rows.map(post => reaction(post.ref,owner)),...profiles.map(profile => followCollection.doc(profile)));
    const marked = new Set(markers.filter(marker => marker.exists).map(marker => marker.ref.path));
    return rows.map(row => {
      const post = row.data();
      return {
        id:row.id, profile:post.owner, alias:post.alias, title:post.title, status:post.status,
        progress:post.progress, score:post.score, at:new Date(post.at).toISOString(), likes:post.likes,
        mine:post.owner === owner, liked:marked.has(reaction(row.ref,owner).path), followed:marked.has(followCollection.doc(post.owner).path)
      };
    });
  }

  async function deletePost(owner, id) {
    const post = posts.doc(id);
    const deleted = await db.runTransaction(async transaction => {
      const current = await transaction.get(post);
      if (!current.exists || current.get('owner') !== owner) return false;
      transaction.delete(post);
      return true;
    });
    if (deleted) await db.recursiveDelete(post.collection('reactions')).catch(error => console.warn('Segnalibro reaction cleanup',error.code || error.name));
  }

  async function setLike(owner, id, active) {
    const post = posts.doc(id);
    const marker = reaction(post,owner);
    await db.runTransaction(async transaction => {
      const [current, previous] = await transaction.getAll(post,marker);
      if (!current.exists || previous.exists === active) return;
      if (active) transaction.set(marker,{});
      else transaction.delete(marker);
      transaction.update(post,{likes:Math.max(0,current.get('likes') + (active ? 1 : -1))});
    });
  }

  async function setFollow(owner, profile, active) {
    const marker = following(owner).doc(profile);
    if (!active) await marker.delete();
    else if (profile !== owner && !(await posts.where('owner','==',profile).limit(1).get()).empty) await marker.set({});
  }

  return {readLibrary,saveLibrary,createPost,readFeed,deletePost,setLike,setFollow};
}
