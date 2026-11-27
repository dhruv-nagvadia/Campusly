import { useLogoutMutation } from '@/redux/api/auth/authApi';
import { baseApi } from '@/redux/api/baseApi';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { signedOut } from '@/redux/slices/session/sessionSlice';

export const useMoreScreen = () => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.session.user);
  const [logout, { isLoading }] = useLogoutMutation();

  const onSignOut = async () => {
    try {
      await logout().unwrap();
    } finally {
      // Sign out locally even if the server call fails.
      dispatch(baseApi.util.resetApiState());
      dispatch(signedOut());
    }
  };

  return { user, isSigningOut: isLoading, onSignOut };
};
