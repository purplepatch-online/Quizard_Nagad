"use client";

import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import clientFetch from '@/lib/clientFetch';
import { baseUrl, dataContext, portal } from '../../context/DataContext.js';
import avatar1 from '../../assets/avatar/avatar1.png';
import avatar2 from '../../assets/avatar/avatar2.png';
import avatar3 from '../../assets/avatar/avatar3.png';
import avatar4 from '../../assets/avatar/avatar4.png';
import avatar5 from '../../assets/avatar/avatar5.png';
import avatar6 from '../../assets/avatar/avatar6.png';
import avatar7 from '../../assets/avatar/avatar7.png';
import avatar8 from '../../assets/avatar/avatar8.png';
import avatar9 from '../../assets/avatar/avatar9.png';
import avatar10 from '../../assets/avatar/avatar10.png';
import activityLogSubmission from '../../helper/activitylog';
import analyticEvent from '../../helper/gaEvent';
import { FaCamera, FaCheck } from 'react-icons/fa';
import { Loader2, AlertCircle, X } from 'lucide-react';
import { toBengaliNumber } from '../../utils';
import { deleteImage, uploadImage } from '../../lib/action';
import { getAvatarImageUrl, getDefaultAvatarSrc } from '../../utils/avatar';
import AvatarImage from '../AvatarImage';

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object' && image.src) return image.src;
  return image;
};

const avatars = [
  avatar1, avatar2, avatar3, avatar4, avatar5, avatar6, avatar7, avatar8, avatar9, avatar10
];

async function prepareAvatarFile(file) {
  const maxTransportSize = 900 * 1024;
  if (!file || file.size <= maxTransportSize || typeof window === 'undefined') return file;

  const image = await createImageBitmap(file);
  const maxDimension = 1200;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  const compressed = await new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/webp', 0.82);
  });
  if (!compressed) return file;

  return new File([compressed], `${file.name.replace(/\.[^.]+$/, '')}.webp`, {
    type: 'image/webp',
    lastModified: Date.now(),
  });
}

function getAvatarObjectKey(value) {
  if (!value) return null;
  if (value.startsWith('avatars/')) return value;

  try {
    const url = new URL(value);
    const marker = '/quizard-images/';
    const markerIndex = url.pathname.indexOf(marker);
    const key = markerIndex >= 0
      ? decodeURIComponent(url.pathname.slice(markerIndex + marker.length))
      : '';
    return key.startsWith('avatars/') ? key : null;
  } catch {
    return null;
  }
}

const ProfileEditModal = ({ showProfileEditModal, setShowProfileEditModal }) => {
  const { token, playerData, setPlayerData } = useContext(dataContext);
  const [nameValue, setNameValue] = useState(playerData?.name || '');
  const [activePart, setActivePart] = useState(playerData?.avatar_img ? 'img' : 'avatar');
  const [avatarId, setAvatarId] = useState(playerData?.avatar_id || 1);
  const [images, setImages] = useState([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (playerData) {
      setNameValue(playerData?.name || '');
      setAvatarId(playerData?.avatar_id || 1);
      setActivePart(playerData?.avatar_img ? 'img' : 'avatar');
      setErrorMessage('');
      setImages([]);
    }
  }, [playerData, showProfileEditModal]);

  const handleClose = (open) => {
    if (isUpdating) return;
    if (!open) {
      setErrorMessage('');
      setImages([]);
    }
    setShowProfileEditModal(open);
  };

  const handleFileSelect = (file) => {
    if (!file) return;

    const validExtensions = ['jpg', 'jpeg', 'png', 'webp'];
    const validMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const ext = file.name.split('.').pop()?.toLowerCase();

    if (!validExtensions.includes(ext) || !validMimeTypes.includes(file.type)) {
      setErrorMessage('শুধুমাত্র JPG, PNG বা WEBP ছবি গ্রহণযোগ্য');
      return;
    }

    if (file.size > 5242880) {
      setErrorMessage('ছবির আকার সর্বোচ্চ ৫MB হতে হবে');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setImages([{ file, data_url: e.target.result }]);
      setErrorMessage('');
    };
    reader.readAsDataURL(file);
  };

  const onFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  async function updateOperation() {
    setErrorMessage('');
    const trimmedName = nameValue.trim();
    if (trimmedName.length > 30) {
      setErrorMessage('নাম সর্বোচ্চ ৩০ অক্ষরের হতে হবে');
      return;
    }

    setIsUpdating(true);
    const primaryUrl = `${baseUrl}/api/participantProfileEdit/?portal=${portal || 15}`;
    let pendingAvatarKey = null;

    try {
      const previousAvatarKey = getAvatarObjectKey(playerData?.avatar_img);
      let avatarImg = activePart === 'img' ? (playerData?.avatar_img || '') : '';

      // Upload to MinIO S3 if a new image was selected
      if (activePart === 'img' && images[0]?.file) {
        const uploadFile = await prepareAvatarFile(images[0].file);
        const uploadData = new FormData();
        uploadData.append('file', uploadFile);
        const uploadResult = await uploadImage(uploadData, 'avatars');
        if (!uploadResult?.success || !uploadResult.key) {
          throw new Error(uploadResult?.error || 'ছবি সংরক্ষণ করা যায়নি');
        }
        avatarImg = uploadResult.key;
        pendingAvatarKey = uploadResult.key;
      }

      const payload = { name: trimmedName, avatar_id: avatarId };
      if (activePart !== 'img') payload.avatar_img = '';
      else if (images[0]?.file) payload.avatar_img = avatarImg;
      const headers = token ? { Authorization: `Token ${token}` } : {};
      const response = await clientFetch.post(primaryUrl, payload, { headers });

      if (response && (response.status === 200 || response.status === 201) && response.data?.profile) {
        const savedProfile = response.data.profile;
        const newPlayerData = {
          ...playerData,
          ...savedProfile,
          name: savedProfile.name ?? trimmedName,
          avatar_id: savedProfile.avatar_id ?? avatarId,
          avatar_img: savedProfile.avatar_img ?? ''
        };
        // The database now references this object, so failure cleanup must not remove it.
        pendingAvatarKey = null;
        setPlayerData(newPlayerData);
        setShowProfileEditModal(false);

        // Delete the previous custom avatar from MinIO only after successful update
        if (activePart === 'img' && images[0]?.file && previousAvatarKey && previousAvatarKey !== avatarImg) {
          try {
            await deleteImage(previousAvatarKey);
          } catch (deleteError) {
            console.warn('Previous avatar cleanup failed:', deleteError);
          }
        }

        if (playerData?.msisdn) {
          activityLogSubmission("profile_setup", playerData.msisdn);
        }
        analyticEvent('profile', 'profile-update-success');
      } else {
        throw new Error(response?.data?.error || 'প্রোফাইল আপডেট করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } catch (err) {
      console.error("Update profile error:", err);
      // If the API returned an HTTP failure, the database update was rejected;
      // clean up that unreferenced MinIO object. Keep it on transport errors,
      // where the server may have committed the row before the response was lost.
      if (pendingAvatarKey && err?.response?.status) {
        const cleanup = await deleteImage(pendingAvatarKey).catch(() => null);
        if (!cleanup?.success) console.warn('Unlinked avatar cleanup failed.');
      }
      setErrorMessage(err?.response?.data?.error || err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'নেটওয়ার্ক সমস্যা হয়েছে, আবার চেষ্টা করুন।');
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <Dialog open={showProfileEditModal} onOpenChange={handleClose}>
      <DialogContent className="w-[92vw] max-w-[420px] rounded-3xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl border border-slate-200">
        <DialogHeader className="space-y-1 pb-2 text-left border-b border-slate-100">
          <DialogTitle className="text-lg font-bold text-slate-900 font-ador">
            প্রোফাইল এডিট করুন
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 font-ador">
            {playerData?.name
              ? `প্লেয়ার: ${playerData.name}`
              : 'আপনার নাম ও পছন্দের অবতার পরিবর্তন করুন'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Error Message */}
          {errorMessage && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Name Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="inputPlayerName" className="text-xs font-bold text-slate-700 font-ador">
                খেলোয়াড়ের নাম
              </Label>
              <span className="text-[11px] text-slate-400 font-medium font-ador">
                {toBengaliNumber(nameValue.length)}/{toBengaliNumber(30)}
              </span>
            </div>
            <div className="relative flex items-center">
              <Input
                id="inputPlayerName"
                type="text"
                placeholder="আপনার নাম লিখুন"
                maxLength={30}
                value={nameValue}
                onChange={(e) => {
                  setNameValue(e.target.value);
                  setErrorMessage('');
                }}
                className="h-11 rounded-xl border-slate-200 bg-slate-50/80 px-3.5 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus-visible:border-purple-500 focus-visible:bg-white focus-visible:ring-purple-500/20 font-ador"
              />
              {nameValue && (
                <button
                  type="button"
                  onClick={() => setNameValue('')}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-600 p-1 transition-colors"
                  aria-label="Clear name"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Avatar Tabs */}
          <Tabs
            value={activePart}
            onValueChange={(val) => {
              setActivePart(val);
              setErrorMessage('');
            }}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2 bg-slate-100 text-slate-600 rounded-xl p-1 h-10">
              <TabsTrigger
                value="avatar"
                className="rounded-lg text-xs font-bold py-1.5 data-[state=active]:bg-white data-[state=active]:text-purple-700 data-[state=active]:shadow-sm transition-all font-ador cursor-pointer"
              >
                🎨 অবতার
              </TabsTrigger>
              <TabsTrigger
                value="img"
                className="rounded-lg text-xs font-bold py-1.5 data-[state=active]:bg-white data-[state=active]:text-purple-700 data-[state=active]:shadow-sm transition-all font-ador cursor-pointer"
              >
                🖼️ নিজের ছবি
              </TabsTrigger>
            </TabsList>

            {/* Preset Avatars Grid */}
            <TabsContent value="avatar" className="mt-3">
              <div className="h-[140px] bg-slate-50/80 border border-slate-200/80 rounded-2xl p-2.5 flex items-center justify-center">
                <div className="grid grid-cols-5 gap-2.5 justify-items-center w-full">
                  {avatars.map((avt, idx) => {
                    const currentId = idx + 1;
                    const isSelected = avatarId === currentId;
                    return (
                      <button
                        key={currentId}
                        type="button"
                        onClick={() => {
                          setAvatarId(currentId);
                          setErrorMessage('');
                        }}
                        className={cn(
                          "relative w-11 h-11 sm:w-12 sm:h-12 rounded-full cursor-pointer p-0.5 border-2 transition-all duration-200",
                          isSelected
                            ? "border-purple-600 ring-2 ring-purple-600/30 scale-110 -translate-y-0.5"
                            : "border-transparent hover:border-slate-300 hover:scale-105 opacity-85 hover:opacity-100"
                        )}
                        aria-label={`Avatar ${currentId}`}
                      >
                        <AvatarImage
                          src={getImgSrc(avt)}
                          alt={`Avatar ${currentId}`}
                          width={48}
                          height={48}
                          sizes="48px"
                          quality={75}
                          className="w-full h-full rounded-full object-cover bg-white shadow-xs"
                        />
                        {isSelected && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[8.5px] border-2 border-white shadow-xs">
                            <FaCheck />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            {/* Custom Image Upload (MinIO S3 / Database) */}
            <TabsContent value="img" className="mt-3">
              <div className="h-[140px] bg-slate-50/80 border-1.5 border-dashed border-slate-300 rounded-2xl p-2.5 flex items-center justify-center">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={onFileInputChange}
                />
                <div className="w-full">
                  {images.length === 0 ? (
                    playerData?.avatar_img ? (
                      <div className="flex flex-col items-center gap-1.5 py-0.5">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-purple-500 bg-slate-100 shadow-md">
                          <AvatarImage
                            src={getAvatarImageUrl(playerData.avatar_img, baseUrl)}
                            fallbackSrc={getDefaultAvatarSrc(playerData.avatar_id)}
                            alt="Current uploaded avatar"
                            width={64}
                            height={64}
                            sizes="64px"
                            quality={85}
                            className="block h-full w-full object-cover object-center"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="bg-purple-100 hover:bg-purple-200 text-purple-700 font-ador text-xs font-bold"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            ছবি পরিবর্তন
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="bg-rose-100 hover:bg-rose-200 text-rose-700 font-ador text-xs font-bold"
                            onClick={() => {
                              setActivePart('avatar');
                              setImages([]);
                              setErrorMessage('');
                            }}
                          >
                            মুছে ফেলুন
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1 py-3 cursor-pointer rounded-xl transition-all duration-200",
                          isDragging ? "bg-purple-100/70 scale-102 border-purple-400" : "hover:bg-purple-50/60"
                        )}
                      >
                        <div className="w-9 h-9 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-sm shadow-xs">
                          <FaCamera />
                        </div>
                        <span className="text-xs font-bold text-slate-800 font-ador">
                          ছবি আপলোড করতে ট্যাপ করুন
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          JPG, PNG, WEBP (সর্বোচ্চ ৫MB)
                        </span>
                      </div>
                    )
                  ) : (
                    images.map((image, index) => (
                      <div key={index} className="flex flex-col items-center gap-1.5 py-0.5">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-purple-500 bg-slate-100 shadow-md">
                          <AvatarImage
                            src={image.data_url}
                            alt="Uploaded avatar"
                            width={64}
                            height={64}
                            sizes="64px"
                            className="block h-full w-full object-cover object-center"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="bg-purple-100 hover:bg-purple-200 text-purple-700 font-ador text-xs font-bold"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            ছবি পরিবর্তন
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="bg-rose-100 hover:bg-rose-200 text-rose-700 font-ador text-xs font-bold"
                            onClick={() => setImages([])}
                          >
                            মুছে ফেলুন
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            onClick={updateOperation}
            disabled={isUpdating}
            className="w-full h-11 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed font-ador"
          >
            {isUpdating ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>আপডেট হচ্ছে...</span>
              </span>
            ) : (
              'আপডেট করুন'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProfileEditModal;
