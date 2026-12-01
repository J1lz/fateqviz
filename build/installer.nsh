!macro customUnInstall
  IfSilent skip_remove_user_data
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 \
    "Do you also want to remove your local Fateqviz flashcard data folder ($APPDATA\Fateqviz)?$\r$\n$\r$\nChoose No to keep your sets, cards, media, and study history." \
    /SD IDNO IDYES remove_user_data IDNO skip_remove_user_data
  remove_user_data:
    RMDir /r "$APPDATA\Fateqviz"
  skip_remove_user_data:
!macroend
