import avatar1 from '../assets/avatar/avatar1.png';
import avatar2 from '../assets/avatar/avatar2.png';
import avatar3 from '../assets/avatar/avatar3.png';
import avatar4 from '../assets/avatar/avatar4.png';
import avatar5 from '../assets/avatar/avatar5.png';
import avatar6 from '../assets/avatar/avatar6.png';
import avatar7 from '../assets/avatar/avatar7.png';
import avatar8 from '../assets/avatar/avatar8.png';
import avatar9 from '../assets/avatar/avatar9.png';
import avatar10 from '../assets/avatar/avatar10.png';

const avatars = [avatar1, avatar2, avatar3, avatar4, avatar5, avatar6, avatar7, avatar8, avatar9, avatar10];

function publicAvatarBase(baseUrl) {
  try {
    const url = new URL(baseUrl);
    if (!['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname)) return baseUrl;
  } catch {}
  return 'https://dotnet.quizard.live';
}

export function getDefaultAvatarSrc(avatarId) {
  const parsedId = Number.parseInt(avatarId, 10);
  const index = Number.isInteger(parsedId) && parsedId >= 1 && parsedId <= avatars.length
    ? parsedId - 1
    : 0;
  const avatar = avatars[index];
  return avatar?.src || avatar?.default?.src || avatar?.default || avatar;
}

export function getAvatarImageUrl(value, baseUrl = '') {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    if (['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname)) {
      return `${publicAvatarBase(baseUrl).replace(/\/+$/, '')}${url.pathname}${url.search}`;
    }
    return value;
  }

  const cleanValue = value.replace(/^\/+/, '');
  const normalizedKey = cleanValue.startsWith('media/')
    ? cleanValue.replace(/^media\//, '')
    : cleanValue;

  if (normalizedKey.startsWith('avatars/')) {
    const minioBase = process.env.NEXT_PUBLIC_MINIO_PUBLIC_URL || 'https://s3.quizard.live';
    return `${minioBase.replace(/\/+$/, '')}/quizard-images/${normalizedKey}`;
  }
  return `${publicAvatarBase(baseUrl).replace(/\/+$/, '')}/${cleanValue}`;
}

export function getUserAvatarSrc(avatarImgOrUser, avatarIdOrBaseUrl, maybeBaseUrl) {
  let avatarImg = '';
  let avatarId = 1;
  let bUrl = '';

  if (avatarImgOrUser && typeof avatarImgOrUser === 'object') {
    avatarImg = avatarImgOrUser.avatar_img || avatarImgOrUser.avatarImg || '';
    avatarId = avatarImgOrUser.avatar_id || avatarImgOrUser.avatarId || 1;
    bUrl = typeof avatarIdOrBaseUrl === 'string' ? avatarIdOrBaseUrl : '';
  } else {
    avatarImg = avatarImgOrUser || '';
    avatarId = avatarIdOrBaseUrl || 1;
    bUrl = typeof maybeBaseUrl === 'string' ? maybeBaseUrl : '';
  }

  if (avatarImg) {
    return getAvatarImageUrl(avatarImg, bUrl);
  }
  return getDefaultAvatarSrc(avatarId);
}
